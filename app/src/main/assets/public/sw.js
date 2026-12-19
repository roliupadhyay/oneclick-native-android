/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-43e44e5a'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "oneclick-logo.png",
    "revision": "cb4f38dc6e08487cb598c3e121744691"
  }, {
    "url": "offline.html",
    "revision": "1c6d2cccefaf03e671a12095c21957eb"
  }, {
    "url": "index.html",
    "revision": "adee1ed3c32ae507207ef70882842b05"
  }, {
    "url": "icon.svg",
    "revision": "615820d6965d2ddc31e6bf845ba1846c"
  }, {
    "url": "firebase-messaging-sw.js",
    "revision": "1394ca01c4547445d41f19fa35fafea3"
  }, {
    "url": "favicon.ico",
    "revision": "3a00cd192708790db1ba3d6f58fcc48f"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "3156beba70e60d3f054fb2e579d9c681"
  }, {
    "url": "src/assets/images/noc_network_operations_1796659508550.jpg",
    "revision": "bdec39c41e65c170ef824dceca6a7f76"
  }, {
    "url": "src/assets/images/hero_fiber_broadband_1796659508467.jpg",
    "revision": "3610ff260bb7d5296c8a7f9b12f506a6"
  }, {
    "url": "src/assets/images/fiber_router_home_1796659507144.jpg",
    "revision": "5a197a0b3969c4010ecf99c3f9aad1de"
  }, {
    "url": "assets/menu-CWpp6azs.js",
    "revision": null
  }, {
    "url": "assets/index-DUdA-MOj.css",
    "revision": null
  }, {
    "url": "assets/index-CQR1zDJY.js",
    "revision": null
  }, {
    "url": "assets/dualCustomerOtp-mHfFdy2J.js",
    "revision": null
  }, {
    "url": "assets/PaymentModal-AmRfW7Qa.js",
    "revision": null
  }, {
    "url": "assets/PaymentAuthModal-Blez3m9K.js",
    "revision": null
  }, {
    "url": "assets/OperatorPortal-DVovN9Wx.js",
    "revision": null
  }, {
    "url": "assets/InvoiceModal-BSZMUdAT.js",
    "revision": null
  }, {
    "url": "assets/CustomerApp-CGdCN1Nq.js",
    "revision": null
  }, {
    "url": "assets/aistudio/image_bac30e5f.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_a314ab99.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_9f9981da.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_977379a5_8de6a0f3.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/image_8c30b35a.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_76222030.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_6e234602.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_6b098f89.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_406a00de.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_3c37e2a4.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_39966dd1.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_2a65d903.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_1b22fb9c.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_1041b370.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_0d657e07.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-20-00-27-38-69_b859036e9805527b3deb73e7bedd6075_ade50955.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-19-21-24-36-35_b859036e9805527b3deb73e7bedd6075_d76a766e.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-19-21-24-06-32_b859036e9805527b3deb73e7bedd6075_03debcb0.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-18-23-56-13-86_40deb401b9ffe8e1df2f1cc5ba480b12_109476fd.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-18-17-31-19-44_40deb401b9ffe8e1df2f1cc5ba480b12_a2dbc19f.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-18-15-40-27-14_b859036e9805527b3deb73e7bedd6075_52e1fbda.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-11-07-35-25-59_40deb401b9ffe8e1df2f1cc5ba480b12_678dd668.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-10-23-38-27-11_40deb401b9ffe8e1df2f1cc5ba480b12_44147089.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-10-22-48-33-88_40deb401b9ffe8e1df2f1cc5ba480b12_f4ff11a6.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-09-20-07-30-17_49b96b5fbae0d12a18edc4a3afe0dfd9_ab4c1b50.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-09-20-06-36-52_944a2809ea1b4cda6ef12d1db9048ed3_d8ef7985.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-09-19-49-39-54_40deb401b9ffe8e1df2f1cc5ba480b12_2a826a5a.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-09-19-37-53-63_40deb401b9ffe8e1df2f1cc5ba480b12_074eecb2.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-09-19-26-23-14_40deb401b9ffe8e1df2f1cc5ba480b12_c0298a9d.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-09-14-51-42-09_40deb401b9ffe8e1df2f1cc5ba480b12_a1f8b371.jpg",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "3156beba70e60d3f054fb2e579d9c681"
  }, {
    "url": "firebase-messaging-sw.js",
    "revision": "1394ca01c4547445d41f19fa35fafea3"
  }, {
    "url": "icon.svg",
    "revision": "615820d6965d2ddc31e6bf845ba1846c"
  }, {
    "url": "offline.html",
    "revision": "1c6d2cccefaf03e671a12095c21957eb"
  }, {
    "url": "manifest.json",
    "revision": "6fb1308527c15d03c4861102f6009c5f"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/api\//, /^\/assets\//, /^\/\.well-known\//, /^\/firebase-messaging-sw\.js$/i, /^\/OneClickBroadband\.apk$/i, /\.(?:css|js|mjs|map|json|png|jpg|jpeg|svg|ico|webp|woff2?|txt|xml|apk)$/i]
  }));
  workbox.registerRoute(/\.apk$/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/\/api\/.*/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
