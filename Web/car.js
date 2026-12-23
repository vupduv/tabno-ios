// The car side of the page: tells the app when an input wants the keyboard, takes the keyboard's keys, and leaves the
// place of YouTube's bottom tab bar to the app's own bar. Injected at document start, main frame only.
// Built from Tabno Android's yt_car_input.js.
(function () {
	if (window.__tabno) return;
	var YT = /(^|\.)youtube\.com$/.test(location.hostname);
	var HOME = 'https://m.youtube.com/';
	var AFTER_TOUCH = 2000;   // ms after a touch in which a focus counts as asked for
	var AFTER_CLICK = 350;    // ms from the finger's lift until its click is surely over
	var SEARCH_WAIT = 5000;   // ms for YouTube's search box to come up

	function post(m) {
		try { webkit.messageHandlers.tabno.postMessage(m); } catch (err) { }
	}

	// ---------------------------------------------------------------- which input the keyboard is for

	var KINDS = { text: 'text', search: 'search', email: 'email', password: 'password', tel: 'number', number: 'number', url: 'url' };
	function kindOf(e) {
		if (!e || e.disabled || e.readOnly) return null;
		if (e.tagName === 'TEXTAREA') return 'text';
		if (e.tagName !== 'INPUT') return null;
		return isSearch(e) ? 'search' : KINDS[(e.getAttribute('type') || 'text').toLowerCase()] || null;
	}
	function isSearch(e) {
		return YT && e.name === 'search_query';
	}
	function visible(e) {
		return !!e && e.isConnected && e.getBoundingClientRect().width > 0;
	}
	function searchInput() {
		return [].filter.call(document.querySelectorAll('input[name="search_query"]'), visible)[0] || null;
	}

	var target = null;
	function current() {
		// YouTube can build its search box anew under the keyboard.
		if (target && !visible(target)) target = isSearch(target) ? searchInput() : null;
		return target;
	}
	function open(e) {
		var kind = kindOf(e);
		if (!kind || target === e) return;
		target = e;
		post({ type: 'keyboard', open: true, kind: kind });
		// A search box that already holds a query: YouTube shows suggestions only on typing.
		if (kind === 'search' && e.value) setTimeout(function () { if (target === e) typed(e, e.value); }, 80);
	}
	function close() {
		if (!target) return;
		target = null;
		post({ type: 'keyboard', open: false });
	}

	// The search box's x and the arrow that copies a suggestion into the box: typing goes on.
	var KEEP = '.ytSearchboxComponentClearButton,.ytSuggestionComponentQueryBuilderButton';
	var lastTouch = 0, choosing = false, focusedAtTouch = null, closing = 0;
	document.addEventListener('touchstart', function (ev) {
		var t = ev.target;
		lastTouch = Date.now();
		choosing = !!t.closest && !!t.closest('.ytSuggestionComponentMweb') && !t.closest(KEEP);
		focusedAtTouch = document.activeElement;
		clearTimeout(closing);
	}, { capture: true, passive: true });
	// A touch anywhere else closes the keyboard, but only once its click is over: the page grows when the keyboard goes,
	// and the click would land on something else.
	function touchOver(ev) {
		lastTouch = Date.now();
		var t = ev.target, e = target;
		if (!e || t === e || (t.closest && t.closest(KEEP))) return;
		clearTimeout(closing);
		closing = setTimeout(function () { if (target === e) close(); }, AFTER_CLICK);
	}
	document.addEventListener('touchend', touchOver, { capture: true, passive: true });
	document.addEventListener('touchcancel', touchOver, { capture: true, passive: true });

	// Not the focus a page gives by itself while it loads. YouTube focuses its search box after a tap on the magnifier;
	// also after one on a suggestion, on its way to the results: no keyboard for that.
	document.addEventListener('focusin', function (ev) {
		var e = ev.target;
		if (Date.now() - lastTouch < AFTER_TOUCH && !choosing) open(e);
	}, true);
	// A tap on an input that had the focus all along (keyboard put away before): no focusin.
	document.addEventListener('click', function (ev) {
		if (ev.isTrusted && ev.target === document.activeElement && ev.target === focusedAtTouch) open(ev.target);
	}, true);
	// No closing on focusout: without a keyboard of its own iOS may take the focus away while we still type. Only when
	// the input itself is gone (see tick).
	window.addEventListener('pagehide', close);
	// The keyboard takes half of the page: keep a form's input in what is left.
	window.addEventListener('resize', function () {
		if (target && !isSearch(target) && visible(target)) target.scrollIntoView({ block: 'center' });
	});

	// ---------------------------------------------------------------- keys

	// Native setter: frameworks (YouTube's, Google sign-in) track the value themselves.
	function typed(e, text, caret, data) {
		var proto = e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
		Object.getOwnPropertyDescriptor(proto, 'value').set.call(e, text);
		// Email and number inputs have no caret to ask for or to set.
		if (caret !== undefined) try { e.setSelectionRange(caret, caret); } catch (err) { }
		e.dispatchEvent(new InputEvent('input', {
			bubbles: true, data: data || null, inputType: data === '' ? 'deleteContentBackward' : 'insertText'
		}));
	}
	// Replaces the selection by text; with nothing selected and no text, deletes the character before the caret.
	function edit(text) {
		var e = current();
		if (!e) return;
		var v = e.value, from = null, to = null;
		if (document.activeElement === e) try { from = e.selectionStart; to = e.selectionEnd; } catch (err) { }
		else e.focus({ preventScroll: true });
		if (from === null) from = to = v.length;
		var head = v.slice(0, from);
		if (!text && from === to) head = Array.from(head).slice(0, -1).join('');
		typed(e, head + text + v.slice(to), head.length + text.length, text);
	}
	function submit() {
		var e = current();
		if (!e) return;
		if (isSearch(e)) {
			var q = e.value.trim();
			if (!q) return;
			close();
			// Straight to the results: a made-up Enter is not trusted everywhere.
			location.href = '/results?search_query=' + encodeURIComponent(q);
			return;
		}
		close(); // first: the page may go on to another input, which opens it again
		e.dispatchEvent(new Event('change', { bubbles: true }));
		['keydown', 'keypress', 'keyup'].forEach(function (type) {
			e.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
		});
		if (e.form) {
			var b = e.form.querySelector('button[type=submit],input[type=submit]');
			if (b) b.click();
			else if (e.form.requestSubmit) e.form.requestSubmit();
		}
	}
	function blur() {
		var e = target;
		clearTimeout(closing);
		target = null;
		if (e) e.blur();
	}

	// ---------------------------------------------------------------- the app's bar

	var FLAG = 'tabno-search'; // search asked for on a page without a search box: opened on the home page
	var searching = 0;
	function search(fresh) {
		if (!YT) {
			location.href = HOME;
			return;
		}
		clearInterval(searching);
		var began = Date.now(), clicked = 0;
		function look() {
			var e = searchInput();
			if (e) {
				clearInterval(searching);
				e.focus({ preventScroll: true });
				open(e);
				return;
			}
			// The magnifier, or the query on the results page. Again if the first click came before YouTube listened.
			var b = document.querySelector('ytm-mobile-topbar-renderer .topbar-button-search-button,ytm-mobile-topbar-renderer .search-bar-text');
			if (b && Date.now() - clicked > 1000) {
				clicked = Date.now();
				b.click();
			}
			if (Date.now() - began < SEARCH_WAIT) return;
			clearInterval(searching);
			if (fresh === true) return; // already the fallback: no loop
			try { sessionStorage.setItem(FLAG, Date.now()); } catch (err) { }
			location.href = '/';
		}
		searching = setInterval(look, 100);
		look();
	}
	// In-app through YouTube's own controls (no page load); by address where they are missing. The tab bar is hidden
	// but still works; the watch page has none.
	function go(selector, path, again) {
		// Out of search mode first, or it stays over the new page.
		var back = YT && !again && searchInput() && document.querySelector('ytm-mobile-topbar-renderer .mobile-topbar-back-arrow');
		if (back) {
			close();
			back.click();
			setTimeout(function () { go(selector, path, true); }, 300);
			return;
		}
		var b = document.querySelector(selector);
		if (YT && b) b.click();
		else location.href = YT ? path : HOME + path.slice(1);
	}

	window.__tabno = {
		insert: function (text) { edit(String(text)); },
		backspace: function () { edit(''); },
		submit: submit,
		blur: blur,
		search: search,
		home: function () { go('ytm-pivot-bar-item-renderer .pivot-w2w,ytm-mobile-topbar-renderer ytm-home-logo button', '/'); },
		you: function () { go('ytm-pivot-bar-item-renderer .pivot-you', '/feed/you'); },
		subs: function () { go('ytm-pivot-bar-item-renderer .pivot-subs', '/feed/subscriptions'); }
	};

	// ---------------------------------------------------------------- looks

	var css = document.createElement('style');
	css.textContent =
		'*,*::before,*::after{-webkit-tap-highlight-color:transparent !important}' + (!YT ? '' :
		// Invisible rather than display:none: its tabs still take our clicks.
		'ytm-pivot-bar-renderer{visibility:hidden !important;pointer-events:none !important}' +
		'ytm-app{padding-bottom:0 !important}' +
		// No speech recognition in a web view.
		'ytm-mobile-topbar-renderer .ytSearchboxComponentVoiceSearchWrapper,' +
		'ytm-mobile-topbar-renderer .mobile-topbar-header-voice-search-button{display:none !important}' +
		// Suggestions: three rows above the keyboard, each a tap target over its whole width.
		'.ytSuggestionComponentMweb{min-height:42px !important;display:flex !important;align-items:center !important}' +
		'.ytSuggestionComponentMweb .ytSuggestionComponentText{flex:1 1 auto;min-width:0;min-height:42px;display:flex;align-items:center}' +
		'.ytSuggestionComponentMweb .ytSuggestionComponentText *{font-size:17px !important;line-height:22px !important}');

	// ---------------------------------------------------------------- what no event tells

	var last = '';
	function tick() {
		var root = document.head || document.documentElement;
		if (!root) return; // before the page's first tag
		if (!css.isConnected) root.appendChild(css);
		if (target && !current()) {
			// Search mode left, the sign-in went a step on.
			target = null;
			post({ type: 'keyboard', open: false });
		}
		if (!document.body) return;
		var known = window.ytcfg && ytcfg.get && ytcfg.get('LOGGED_IN');
		var state = {
			type: 'state', path: location.pathname,
			signedIn: YT && (typeof known === 'boolean' ? known : /(^|; )(SAPISID|__Secure-3PAPISID)=/.test(document.cookie))
		};
		var now = JSON.stringify(state);
		if (now === last) return;
		last = now;
		post(state);
	}
	tick();
	document.addEventListener('readystatechange', tick);
	setInterval(tick, 500);

	addEventListener('load', function () {
		var asked = 0;
		try {
			asked = +sessionStorage.getItem(FLAG) || 0;
			sessionStorage.removeItem(FLAG);
		} catch (err) { }
		if (Date.now() - asked < 15000) search(true);
	});
})();
