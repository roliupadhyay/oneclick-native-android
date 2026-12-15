package com.example.util

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.location.Address
import android.location.Geocoder
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.util.Base64
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.core.content.FileProvider
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.Locale
import kotlin.coroutines.resume
import kotlin.math.max
import kotlin.math.roundToInt

data class GpsLocationResult(
    val latitude: Double,
    val longitude: Double,
    val gpsLocation: String,
    val resolvedAddress: String,
    val detectedPinCode: String,
    val mapsUrl: String
)

object OneClickDeviceUtils {

    @SuppressLint("MissingPermission")
    suspend fun detectCurrentGpsLocation(context: Context): Result<GpsLocationResult> =
        withContext(Dispatchers.IO) {
            try {
                val fusedClient = LocationServices.getFusedLocationProviderClient(context)
                val cts = CancellationTokenSource()

                var location: Location? = try {
                    fusedClient.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, cts.token).await()
                } catch (_: Exception) {
                    null
                }

                if (location == null) {
                    location = try {
                        fusedClient.lastLocation.await()
                    } catch (_: Exception) {
                        null
                    }
                }

                if (location == null) {
                    location = fallbackLastKnownLocation(context)
                }

                if (location == null) {
                    return@withContext Result.failure(
                        IllegalStateException("Unable to detect GPS fix. Please enable Location / GPS and try again.")
                    )
                }

                val lat = location.latitude
                val lng = location.longitude
                val formattedLat = String.format(Locale.US, "%.6f", lat)
                val formattedLng = String.format(Locale.US, "%.6f", lng)
                val gpsLabel = "$formattedLat, $formattedLng"
                val mapsUrl = "https://maps.google.com/?q=$formattedLat,$formattedLng"

                val addressObj = reverseGeocodeAddress(context, lat, lng)
                val resolvedAddress = formatAddressLine(addressObj)
                    .ifBlank { "GPS: $gpsLabel (Kalyan East)" }
                val detectedPin = addressObj?.postalCode
                    ?.filter(Char::isDigit)
                    ?.takeIf { it.length == 6 }
                    ?: Regex("\\b(\\d{6})\\b").find(resolvedAddress)?.groupValues?.getOrNull(1)
                    ?: ""

                Result.success(
                    GpsLocationResult(
                        latitude = lat,
                        longitude = lng,
                        gpsLocation = gpsLabel,
                        resolvedAddress = resolvedAddress,
                        detectedPinCode = detectedPin,
                        mapsUrl = mapsUrl
                    )
                )
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    @SuppressLint("MissingPermission")
    private fun fallbackLastKnownLocation(context: Context): Location? {
        return try {
            val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
            val providers = listOf(
                LocationManager.GPS_PROVIDER,
                LocationManager.NETWORK_PROVIDER,
                LocationManager.PASSIVE_PROVIDER
            )
            providers.mapNotNull { provider ->
                try {
                    if (lm.isProviderEnabled(provider)) lm.getLastKnownLocation(provider) else null
                } catch (_: Exception) {
                    null
                }
            }.maxByOrNull { it.time }
        } catch (_: Exception) {
            null
        }
    }

    private suspend fun reverseGeocodeAddress(context: Context, lat: Double, lng: Double): Address? {
        if (!Geocoder.isPresent()) return null
        val geocoder = Geocoder(context, Locale.getDefault())
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            suspendCancellableCoroutine { cont ->
                try {
                    geocoder.getFromLocation(lat, lng, 1) { addresses ->
                        if (cont.isActive) cont.resume(addresses.firstOrNull())
                    }
                } catch (_: Exception) {
                    if (cont.isActive) cont.resume(null)
                }
            }
        } else {
            try {
                @Suppress("DEPRECATION")
                geocoder.getFromLocation(lat, lng, 1)?.firstOrNull()
            } catch (_: Exception) {
                null
            }
        }
    }

    private fun formatAddressLine(address: Address?): String {
        if (address == null) return ""
        val fullLine = (0..address.maxAddressLineIndex)
            .mapNotNull { idx -> address.getAddressLine(idx)?.trim()?.takeIf { it.isNotBlank() } }
            .joinToString(", ")
        if (fullLine.isNotBlank()) return fullLine

        return listOfNotNull(
            address.featureName,
            address.thoroughfare,
            address.subLocality,
            address.locality,
            address.adminArea,
            address.postalCode
        ).map { it.trim() }.filter { it.isNotBlank() }.distinct().joinToString(", ")
    }

    fun createKycCameraImageUri(context: Context, docKey: String): Uri {
        val dir = File(context.cacheDir, "kyc_captures").apply { mkdirs() }
        val file = File(dir, "kyc_${docKey}_${System.currentTimeMillis()}.jpg")
        return FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
    }

    /**
     * Compresses any Gallery/Camera image URI into a lightweight Base64 JPEG data URL
     * capped at ~148 KB Base64 (~110 KB raw JPEG) so 4 KYC documents sync cleanly inside
     * a single Firestore 'bookings' document without Firebase Storage.
     */
    suspend fun compressUriToBase64Jpeg(
        context: Context,
        uri: Uri,
        maxBase64Bytes: Int = 148_000
    ): Result<String> = withContext(Dispatchers.IO) {
        try {
            val resolver = context.contentResolver
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            resolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream, null, bounds)
            } ?: return@withContext Result.failure(IllegalArgumentException("Unable to read selected image."))

            val srcW = bounds.outWidth
            val srcH = bounds.outHeight
            if (srcW <= 0 || srcH <= 0) {
                return@withContext Result.failure(IllegalArgumentException("Invalid image file."))
            }

            val maxDimension = 1080
            var sampleSize = 1
            while ((srcW / sampleSize) > maxDimension * 2 || (srcH / sampleSize) > maxDimension * 2) {
                sampleSize *= 2
            }

            val decodeOpts = BitmapFactory.Options().apply {
                inSampleSize = sampleSize
                inPreferredConfig = Bitmap.Config.RGB_565
            }
            var bitmap = resolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream, null, decodeOpts)
            } ?: return@withContext Result.failure(IllegalStateException("Could not decode image."))

            val longest = max(bitmap.width, bitmap.height)
            if (longest > maxDimension) {
                val scale = maxDimension.toFloat() / longest.toFloat()
                val scaled = Bitmap.createScaledBitmap(
                    bitmap,
                    max(1, (bitmap.width * scale).roundToInt()),
                    max(1, (bitmap.height * scale).roundToInt()),
                    true
                )
                if (scaled != bitmap) bitmap.recycle()
                bitmap = scaled
            }

            // Base64 adds ~33% overhead, so raw JPEG limit = maxBase64Bytes * 3 / 4
            val maxRawBytes = (maxBase64Bytes * 3) / 4
            var compressedBytes: ByteArray
            var quality = 80

            while (true) {
                val baos = ByteArrayOutputStream()
                bitmap.compress(Bitmap.CompressFormat.JPEG, quality, baos)
                compressedBytes = baos.toByteArray()

                if (compressedBytes.size <= maxRawBytes) break

                if (quality > 34) {
                    quality -= 12
                } else if (max(bitmap.width, bitmap.height) > 480) {
                    val scaled = Bitmap.createScaledBitmap(
                        bitmap,
                        max(1, (bitmap.width * 0.78f).roundToInt()),
                        max(1, (bitmap.height * 0.78f).roundToInt()),
                        true
                    )
                    if (scaled != bitmap) bitmap.recycle()
                    bitmap = scaled
                    quality = 60
                } else {
                    break
                }
            }

            bitmap.recycle()
            val b64 = Base64.encodeToString(compressedBytes, Base64.NO_WRAP)
            Result.success("data:image/jpeg;base64,$b64")
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    fun decodeBase64ToImageBitmap(rawBase64: String): ImageBitmap? {
        if (rawBase64.isBlank()) return null
        return try {
            val clean = rawBase64.substringAfter("base64,", rawBase64).trim()
            val bytes = Base64.decode(clean, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
        } catch (_: Exception) {
            null
        }
    }

    fun approxBase64SizeKb(rawBase64: String): Int {
        if (rawBase64.isBlank()) return 0
        return max(1, (rawBase64.length + 512) / 1024)
    }
}
