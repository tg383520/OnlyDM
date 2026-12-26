(function (win) {
  'use strict';
  if (!win || win.top !== win || !win.location || win.location.origin !== 'https://www.instagram.com') return;
  if (win.__onlydmPushInstalled) return;
  win.__onlydmPushInstalled = true;

  var init = win.__onlydmPushInit;
  var currentSub = (init && typeof init === 'object' && init.endpoint && init.p256dh && init.auth)
    ? { endpoint: String(init.endpoint), p256dh: String(init.p256dh), auth: String(init.auth) }
    : null;

  var seq = 0;
  var pending = {};
  var bridgeHooked = false;

  function bytesToBase64Url(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return win.btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64UrlToBuffer(s) {
    var b64 = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var bin = win.atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }

  function keyToBase64Url(k) {
    if (typeof k === 'string') {
      var s = k.trim().replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      return s || null;
    }
    if (!k) return null;
    if (k instanceof win.ArrayBuffer || Object.prototype.toString.call(k) === '[object ArrayBuffer]') {
      return k.byteLength ? bytesToBase64Url(new Uint8Array(k)) : null;
    }
    if (ArrayBuffer.isView(k)) {
      return k.byteLength ? bytesToBase64Url(new Uint8Array(k.buffer, k.byteOffset, k.byteLength)) : null;
    }
    return null;
  }

  function onBridgeMessage(ev) {
    var data = ev && ev.data;
    if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { return; } }
    if (!data || typeof data !== 'object' || data.type !== 'pushSubscribe') return;
    var id = data.reqId;
    var entry = id && pending[id];
    if (!entry) return;
    delete pending[id];
    win.clearTimeout(entry.timer);
    if (data.ok && data.endpoint && data.p256dh && data.auth) {
      currentSub = { endpoint: String(data.endpoint), p256dh: String(data.p256dh), auth: String(data.auth) };
      entry.resolve(new PushSubscription(currentSub));
    } else {
      entry.reject(new Error('Push subscribe failed'));
    }
  }

  function hookBridge(b) {
    if (!b || bridgeHooked) return;
    bridgeHooked = true;
    if (typeof b.addEventListener === 'function') {
      b.addEventListener('message', onBridgeMessage);
    } else {
      var prev = b.onmessage;
      b.onmessage = function (ev) {
        if (typeof prev === 'function') prev.call(this, ev);
        onBridgeMessage(ev);
      };
    }
  }

  function PushSubscription(sub) {
    this._sub = { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth };
  }
  Object.defineProperty(PushSubscription.prototype, 'endpoint', {
    get: function () { return this._sub.endpoint; }
  });
  Object.defineProperty(PushSubscription.prototype, 'expirationTime', {
    get: function () { return null; }
  });
  PushSubscription.prototype.getKey = function (name) {
    if (name !== 'p256dh' && name !== 'auth') return null;
    return base64UrlToBuffer(this._sub[name]);
  };
  PushSubscription.prototype.toJSON = function () {
    return {
      endpoint: this._sub.endpoint,
      expirationTime: null,
      keys: { p256dh: this._sub.p256dh, auth: this._sub.auth }
    };
  };
  PushSubscription.prototype.unsubscribe = function () {
    currentSub = null;
    var b = win.onlydmNative;
    if (b && typeof b.postMessage === 'function') {
      try { b.postMessage(JSON.stringify({ cmd: 'pushUnsubscribe' })); } catch (e) {}
    }
    return Promise.resolve(true);
  };

  function PushManager() {}
  PushManager.prototype.subscribe = function (options) {
    var key = keyToBase64Url(options && options.applicationServerKey);
    if (!key) return Promise.reject(new Error('Invalid applicationServerKey'));
    var b = win.onlydmNative;
    if (!b || typeof b.postMessage !== 'function') {
      return Promise.reject(new Error('Push bridge unavailable'));
    }
    hookBridge(b);
    var id = 'p' + (++seq);
    return new Promise(function (resolve, reject) {
      var timer = win.setTimeout(function () {
        if (pending[id]) {
          delete pending[id];
          reject(new Error('Push subscribe timeout'));
        }
      }, 35000);
      pending[id] = { resolve: resolve, reject: reject, timer: timer };
      try {
        b.postMessage(JSON.stringify({ cmd: 'pushSubscribe', key: key, reqId: id }));
      } catch (e) {
        delete pending[id];
        win.clearTimeout(timer);
        reject(e);
      }
    });
  };
  PushManager.prototype.getSubscription = function () {
    return Promise.resolve(currentSub ? new PushSubscription(currentSub) : null);
  };
  PushManager.prototype.permissionState = function () {
    return Promise.resolve('granted');
  };

  function Notification() {}
  Object.defineProperty(Notification, 'permission', {
    get: function () { return 'granted'; }
  });
  Notification.requestPermission = function (cb) {
    if (typeof cb === 'function') cb('granted');
    return Promise.resolve('granted');
  };
  Notification.prototype.close = function () {};

  win.PushSubscription = PushSubscription;
  win.PushManager = PushManager;
  win.Notification = Notification;

  var pm = new PushManager();
  if (typeof win.ServiceWorkerRegistration !== 'undefined' && win.ServiceWorkerRegistration.prototype) {
    var P = win.ServiceWorkerRegistration.prototype;
    Object.defineProperty(P, 'pushManager', {
      get: function () { return pm; },
      configurable: true
    });
    if (!P.showNotification) {
      P.showNotification = function () { return Promise.resolve(); };
    }
  }
})(typeof window !== 'undefined' ? window : null);
