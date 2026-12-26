(function (root) {
  'use strict';

  // /stories/ 화면 도우미: 인스타가 피드·프로필로 가려 하면 줄의 다음 사람으로, 가로 스와이프로 다음·이전 사람,
  // 우리 줄에서 연 경우 "스토리 보기" 자동 누르기, 이동 전 화면 덮개. 아이디·주소는 로그에 남기지 않는다.
  var ORDER_KEY = 'onlydm.storyOrder';
  var FROM_KEY = 'onlydm.storyFrom';
  var HOME = '/direct/inbox/';
  var ID_RE = /^[A-Za-z0-9._]{1,30}$/;
  var CLOSE_MS = 3000;
  var MIN_SWIPE = 60;

  // 순수 함수: 현재 사람 뒤(delta=1)·앞(delta=-1) 사람의 이동 주소. 없으면 null.
  function neighbor(order, curId, delta) {
    if (!Array.isArray(order)) return null;
    var i = order.indexOf(curId);
    if (i < 0) return null;
    var id = order[i + delta];
    return typeof id === 'string' && ID_RE.test(id) ? '/stories/' + id + '/' : null;
  }

  // 순수 함수: 스토리 밖으로 가려 할 때의 목적지. 닫기 직후이거나 다음이 없으면 DM 목록.
  function leaveTarget(order, curId, closed) {
    if (closed) return HOME;
    return neighbor(order, curId, 1) || HOME;
  }

  // 순수 함수: 스와이프 방향. 'next' | 'prev' | ''
  function swipeDir(dx, dy) {
    if (Math.abs(dx) < MIN_SWIPE || Math.abs(dx) <= Math.abs(dy)) return '';
    return dx < 0 ? 'next' : 'prev';
  }

  function storyId(pathname) {
    var m = /^\/stories\/([^/]+)\/(\d+\/)?$/.exec(pathname || '');
    return m && ID_RE.test(m[1]) ? m[1] : '';
  }

  function install(win, opts) {
    opts = opts || {};
    var ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    if (ns._storyflow) return ns;
    ns._storyflow = true;
    var doc = win.document;
    var closedAt = 0;
    var clicked = '';
    var leaving = false;

    function rr() { return ns.remoteRules || {}; }
    function viewLabel() { return rr().storyViewLabel || '스토리 보기'; }
    function closeLabel() { return rr().storyCloseLabel || '닫기'; }
    function now() { return opts.now ? opts.now() : Date.now(); }
    function getOrder() {
      try {
        var a = JSON.parse(win.sessionStorage.getItem(ORDER_KEY) || '[]');
        return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string' && ID_RE.test(x); }) : [];
      } catch (e) { return []; }
    }
    function fromTray() {
      try { return win.sessionStorage.getItem(FROM_KEY) === '1'; } catch (e) { return false; }
    }
    function lastIsStories() {
      try { return /^\/stories\//.test(new win.URL(win.sessionStorage.getItem('onlydm.lastAllowed') || '', win.location.href).pathname); } catch (e) { return false; }
    }
    function curId() { return storyId(win.location.pathname); }

    function cover() {
      if (doc.querySelector('[data-onlydm-story-cover]')) return;
      var host = doc.body || doc.documentElement;
      var el = doc.createElement('div');
      el.setAttribute('data-onlydm-story-cover', '1');
      el.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;width:100%;height:100%;' +
        'background:rgb(var(--ig-primary-background,0,0,0));z-index:2147483647;';
      host.appendChild(el);
    }

    function go(target) {
      cover();
      if (target === HOME) { try { win.sessionStorage.removeItem(FROM_KEY); } catch (e) { /* 무시 */ } }
      if (opts.replace) opts.replace(target); else win.location.replace(target);
    }

    // 인스타가 스토리 밖으로 가려 할 때(guard가 부름). 처리했으면 true.
    function leave() {
      if (leaving) return true;
      var id = curId();
      if (!id || !fromTray() || !lastIsStories()) return false;
      leaving = true;
      var closed = closedAt && now() - closedAt < CLOSE_MS;
      go(leaveTarget(getOrder(), id, !!closed));
      return true;
    }

    function swipe(dir) {
      var id = curId();
      if (!id || !fromTray() || !lastIsStories()) return false;
      var t = neighbor(getOrder(), id, dir === 'next' ? 1 : -1);
      if (!t) return false;
      leaving = true;
      go(t);
      return true;
    }

    function isCloseTarget(t) {
      if (t && t.nodeType === 3) t = t.parentElement;
      var b = t && t.closest ? t.closest('[role=button]') : null;
      if (!b) return false;
      var svgs = b.querySelectorAll('svg[aria-label]');
      for (var i = 0; i < svgs.length; i++) if (svgs[i].getAttribute('aria-label') === closeLabel()) return true;
      return false;
    }

    doc.addEventListener('click', function (e) {
      if (isCloseTarget(e.target)) closedAt = now();
    }, true);

    var sx = 0, sy = 0, tracking = false;
    doc.addEventListener('touchstart', function (e) {
      var t = e.touches && e.touches[0];
      if (!t || !curId()) { tracking = false; return; }
      sx = t.clientX; sy = t.clientY; tracking = true;
    }, true);
    doc.addEventListener('touchend', function (e) {
      if (!tracking) return;
      tracking = false;
      var t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      var d = swipeDir(t.clientX - sx, t.clientY - sy);
      if (d) swipe(d);
    }, true);

    // 우리 줄에서 연 경우에만 확인 화면의 "스토리 보기"를 누른다(한 사람당 한 번).
    function autoConfirm() {
      var id = curId();
      if (!id || !/^\/stories\/[^/]+\/$/.test(win.location.pathname) || !fromTray() || clicked === id) return;
      var btns = doc.querySelectorAll('[role=button]');
      for (var i = 0; i < btns.length; i++) {
        if ((btns[i].textContent || '').trim() === viewLabel()) {
          clicked = id;
          btns[i].click();
          return;
        }
      }
    }
    function fitStoryReply(e) {
      if (!/^\/stories\//.test(win.location.pathname)) return;
      var ta = e && e.target;
      if (e && e.type === 'resize') ta = doc.activeElement;
      if (!ta || ta.tagName !== 'TEXTAREA') return;
      for (var box = ta.parentElement; box; box = box.parentElement) {
        var h = box.style && box.style.height;
        if (h && /px$/.test(h) && parseFloat(h) > win.innerHeight * 0.6) {
          box.style.setProperty('max-height', '100vh', 'important');
          return;
        }
      }
    }
    doc.addEventListener('focusin', fitStoryReply, true);
    win.addEventListener('resize', fitStoryReply);
    ns.storyLeave = leave;
    ns.storyAutoConfirm = autoConfirm;
    if (typeof win.MutationObserver === 'function') {
      new win.MutationObserver(autoConfirm).observe(doc.documentElement, { childList: true, subtree: true });
    }
    autoConfirm();
    return ns;
  }

  var api = { install: install, neighbor: neighbor, leaveTarget: leaveTarget, swipeDir: swipeDir, storyId: storyId };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && typeof root === 'object') install(root);
})(typeof window !== 'undefined' ? window : undefined);
