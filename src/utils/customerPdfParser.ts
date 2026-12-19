import {
  EditableCustomerImportRow,
  computeStatusFromExpiry,
  formatShortDateIndia,
} from './customerPlanHelpers';

export async function parseCustomerPdfFile(
  file: File,
  existingUserIds: Set<string>,
  onProgress?: (page: number, total: number) => void
): Promise<EditableCustomerImportRow[]> {
  if (onProgress) onProgress(1, 1);
  const text = await file.text().catch(() => '');
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: EditableCustomerImportRow[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const mobileMatch = line.match(/([6-9]\d{9})/);
    const uidMatch = line.match(/\b([a-zA-Z0-9._-]{3,40}_click|[A-Z]{2,5}\d{3,8})\b/i);
    if (!mobileMatch && !uidMatch) continue;
    const userId = uidMatch
      ? uidMatch[1]
      : `OC${mobileMatch?.[1].slice(-6) || rows.length + 1}`;
    const mobile = mobileMatch ? mobileMatch[1] : '';
    const expiryMatch = line.match(/(\d{2}[/-]\d{2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})/);
    const expiryDateRaw = expiryMatch ? expiryMatch[1] : '';
    const fullName =
      line
        .replace(mobile, '')
        .replace(userId, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 60) || userId;
    const expFormatted = expiryDateRaw ? formatShortDateIndia(expiryDateRaw) : '';
    rows.push({
      rowKey: `pdf-${i}-${userId}`,
      selected: true,
      userId,
      fullName,
      name: fullName,
      mobile,
      planCode: 'UL_50Mbps_M',
      expiryDate: expFormatted,
      activationDate: formatShortDateIndia(new Date()),
      expiryDateRaw,
      activationDateRaw: '',
      address: 'Kalyan East, 421306',
      status: computeStatusFromExpiry(expiryDateRaw),
      isExisting: existingUserIds.has(userId.toLowerCase()),
    });
  }

  return rows;
}
