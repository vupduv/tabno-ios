// The car side of the page: tells the app when an input wants the keyboard, takes the keyboard's keys, and leaves the
// place of YouTube's bottom tab bar to the app's own bar. Injected at document start, main frame only.
// Built from Tabno Android's yt_car_input.js.
(function () {
	if (window.__tabno) return;
	var YT = /(^|\.)youtube\.com$/.test(location.hostname);
	var HOME = 'https://m.youtube.com/';
	// The trial of a sharper picture (CarPicture.swift): the page keeps its own player paused and the app shows
	// YouTube's embedded player over it, with this script in it too.
	var EMBED = YT && /^\/embed\//.test(location.pathname);
	var SHARP = YT && !EMBED && window.__tabnoSharp === true;
	var AFTER_TOUCH = 2000;   // ms after a touch in which a focus counts as asked for
	var AFTER_CLICK = 350;    // ms from the finger's lift until its click is surely over
	var SEARCH_WAIT = 5000;   // ms for YouTube's search box to come up

	function post(m) {
		try { webkit.messageHandlers.tabno.postMessage(m); } catch (err) { }
	}

	// Always "in view" for YouTube, or it stops the sound when another app takes the car's screen or the phone locks.
	// On window, capturing: before any listener of the page.
	if (YT) {
		try {
			Object.defineProperty(document, 'hidden', { get: function () { return false; }, configurable: true });
			Object.defineProperty(document, 'visibilityState', { get: function () { return 'visible'; }, configurable: true });
			['visibilitychange', 'webkitvisibilitychange'].forEach(function (type) {
				addEventListener(type, function (ev) { ev.stopImmediatePropagation(); }, true);
			});
		} catch (err) { }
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
				mode(); // the search box is in the page the video covers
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
		if (!YT || !b) {
			location.href = YT ? path : HOME + path.slice(1);
			return;
		}
		// A page that has just loaded may not listen yet.
		var from = location.href;
		b.click();
		if (location.pathname !== path) setTimeout(function () {
			if (location.href === from) location.href = path;
		}, 1500);
	}

	window.__tabno = {
		insert: function (text) { edit(String(text)); },
		backspace: function () { edit(''); },
		submit: submit,
		blur: blur,
		search: search,
		home: function () { go('ytm-pivot-bar-item-renderer .pivot-w2w,ytm-mobile-topbar-renderer ytm-home-logo button', '/'); },
		you: function () { go('ytm-pivot-bar-item-renderer .pivot-you', '/feed/you'); },
		subs: function () { go('ytm-pivot-bar-item-renderer .pivot-subs', '/feed/subscriptions'); },
		fit: nextFit,
		cc: toggleCaptions,
		quality: nextQuality,
		list: toggleList,
		next: function () { beside(1); },
		previous: function () { beside(-1); },
		playHere: playHere
	};

	// ---------------------------------------------------------------- the car's next and previous buttons

	// YouTube's mobile page answers the car's play, pause and seek, but for every video it says that it has no next or
	// previous one. It has: its own buttons over the picture. (Not the player's nextVideo(): that leaves a mix or
	// playlist for a recommendation.)
	function playerButton(n) {
		var b = document.querySelectorAll('#player-control-container .player-middle-controls-prev-next-button')[n];
		return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' ? b : null;
	}
	var TRACK = {
		nexttrack: function () {
			var b = playerButton(1);
			if (b) b.click();
		},
		previoustrack: function () {
			var b = playerButton(0), v = document.querySelector('#movie_player video');
			if (b) b.click();
			else if (v) v.currentTime = 0; // the first one: from its beginning
		}
	};
	if (EMBED) TRACK = { // the page below knows which
		nexttrack: function () { post({ type: 'next' }); },
		previoustrack: function () {
			var v = mainVideo();
			if (v && v.currentTime > 5) v.currentTime = 0;
			else post({ type: 'previous' });
		}
	};
	var session = YT && navigator.mediaSession, setAction = null, watching = false;
	if (session && session.setActionHandler) {
		var proto = Object.getPrototypeOf(session);
		setAction = proto.setActionHandler;
		// These two are ours alone, whatever YouTube sets them to; the rest is YouTube's.
		proto.setActionHandler = function (action, handler) {
			if (!TRACK.hasOwnProperty(action)) return setAction.call(this, action, handler);
		};
	}
	function trackButtons() {
		var on = EMBED || location.pathname === '/watch';
		if (!setAction || on === watching) return;
		watching = on;
		Object.keys(TRACK).forEach(function (action) {
			try { setAction.call(session, action, on ? TRACK[action] : null); } catch (err) { }
		});
	}

	// ---------------------------------------------------------------- the watch page: the picture and nothing else

	// The video has the whole window; YouTube's page is out of sight behind it. What a driver changes is on the app's
	// bar: how the picture sits, captions, quality, and what to play next. That list takes the picture's place while it
	// is open (the sound goes on) and never lies over it.
	var FITS = ['Vừa khung', 'Phóng đầy', 'Kéo giãn'], FIT = 'tabno-fit';
	var FIT_MIN = 0.55;       // less of the picture left than this (a vertical video): shown whole
	var fit = 0, listFor = null;
	try { fit = +localStorage.getItem(FIT) % 3 || 0; } catch (err) { }

	function videoId() {
		if (EMBED) return location.pathname.split('/')[2];
		return location.pathname === '/watch' ? new URLSearchParams(location.search).get('v') : null;
	}
	function fitSuits() {
		var v = mainVideo();
		if (!v || !v.videoWidth || !v.videoHeight || !innerHeight) return true;
		var r = v.videoWidth / v.videoHeight / (innerWidth / innerHeight);
		return Math.min(r, 1 / r) >= FIT_MIN;
	}
	function isListOpen() {
		return !!listFor && listFor === videoId(); // another video was chosen: closed
	}
	function mode() {
		var root = document.documentElement;
		if (!root || !YT) return '';
		var id = videoId();
		if (!isListOpen()) listFor = null;
		var now = !id || searchInput() ? '' : listFor ? 'list' : 'video';
		var changed = root.classList.contains('tabno-video') !== (now === 'video');
		root.classList.toggle('tabno-video', now === 'video');
		root.classList.toggle('tabno-list', now === 'list');
		var on = now === 'video' && fit !== 0 && fitSuits();
		root.classList.toggle('tabno-cover', on && fit === 1);
		root.classList.toggle('tabno-stretch', on && fit === 2);
		if (changed) {
			var p = player();
			if (p && typeof p.setInternalSize === 'function') try { p.setInternalSize(); } catch (err) { }
		}
		return now;
	}

	var bubble = null, bubbleTimer = 0;
	function say(text) {
		if (!bubble) {
			bubble = document.createElement('div');
			bubble.id = 'tabno-bubble';
		}
		if (!bubble.isConnected) document.documentElement.appendChild(bubble);
		bubble.textContent = text;
		bubble.style.opacity = '1';
		clearTimeout(bubbleTimer);
		bubbleTimer = setTimeout(function () { bubble.style.opacity = '0'; }, 1400);
	}

	function nextFit() {
		fit = (fit + 1) % 3;
		try { localStorage.setItem(FIT, fit); } catch (err) { }
		mode();
		say(fit === 0 || fitSuits() ? FITS[fit] : FITS[fit] + ' · video này giữ nguyên hình');
		tick();
	}

	function captions() {
		var p = player(), r = p && call(p, 'getPlayerResponse');
		var list = r && r.captions && r.captions.playerCaptionsTracklistRenderer;
		if (!list || !list.captionTracks || !list.captionTracks.length) return '';
		return call(p, 'isSubtitlesOn') ? 'on' : 'off';
	}
	function toggleCaptions() {
		var was = captions(), p = player();
		if (!was) {
			say('Video này không có phụ đề');
			return;
		}
		call(p, 'toggleSubtitles');
		say(was === 'on' ? 'Tắt phụ đề' : 'Bật phụ đề');
		setTimeout(tick, 200);
	}

	// Up to 1080p: more is lost on a car's screen. An iPhone without MediaSource gets one quality from YouTube, 360p.
	var QUALITIES = { auto: 'Tự động', hd1080: '1080p', hd720: '720p', large: '480p', medium: '360p' };
	var quality = 'auto';
	function qualities() {
		var p = player(), have = p && call(p, 'getAvailableQualityLevels') || [];
		var some = Object.keys(QUALITIES).filter(function (q) { return q !== 'auto' && have.indexOf(q) >= 0; });
		return some.length > 1 ? ['auto'].concat(some) : [];
	}
	function nextQuality() {
		var p = player(), all = qualities();
		if (!all.length) return;
		quality = all[(all.indexOf(quality) + 1) % all.length];
		try { p.setPlaybackQualityRange(quality, quality); } catch (err) { }
		say('Chất lượng: ' + QUALITIES[quality]);
	}

	// A mix or playlist has its list in a panel of its own, which may be closed or not built yet.
	function openPanel(id, tries) {
		if (listFor !== id || tries > 12) return;
		var rows = document.querySelector('.engagement-panel-playlist .engagement-panel-content-wrapper');
		var entry = document.querySelector('ytm-playlist-panel-entry-point.entry-point-showing');
		if (entry && tries % 4 === 0 && !(rows && rows.getBoundingClientRect().height > 0)) entry.click();
		setTimeout(openPanel, 400, id, tries + 1);
	}
	function toggleList() {
		listFor = isListOpen() ? null : videoId();
		mode();
		if (listFor) {
			scrollTo(0, 0);
			openPanel(listFor, 0);
		}
		tick();
	}

	// The app shows its bar on a touch and puts it away by itself.
	if (YT) document.addEventListener('touchstart', function () {
		if (document.documentElement.classList.contains('tabno-video')) post({ type: 'touch' });
	}, { capture: true, passive: true });
	if (YT) ['loadedmetadata', 'resize'].forEach(function (type) {
		document.addEventListener(type, function (ev) { if (ev.target === mainVideo()) mode(); }, true);
	});

	// ---------------------------------------------------------------- the trial of a sharper picture

	var playsHere = null;     // the video the embedded player did not play
	function pictured() {
		var id = SHARP ? videoId() : null;
		return id && id !== playsHere ? id : '';
	}
	function hold() {
		var v = pictured() && mainVideo();
		if (v && !v.paused) v.pause();
	}
	function playHere() {
		playsHere = videoId();
		var p = player();
		if (p) call(p, 'playVideo');
		tick();
	}
	// The mobile player builds its next and previous buttons only once it plays. So by the page's own links: the row
	// beside the current one in a mix or playlist, or else the first recommendation.
	function beside(step) {
		var row = document.querySelector('ytm-playlist-panel-video-renderer[aria-selected=true]');
		if (row) row = step > 0 ? row.nextElementSibling : row.previousElementSibling;
		else if (step > 0) row = document.querySelector('.related-items-container ytm-video-with-context-renderer');
		var a = row && row.querySelector('a[href*="/watch"]');
		if (a) a.click();
	}
	function startAt() {
		var t = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(new URLSearchParams(location.search).get('t') || '');
		return t ? (+t[1] || 0) * 3600 + (+t[2] || 0) * 60 + (+t[3] || 0) : 0;
	}
	var over = false, gaveUp = false;
	function watchEmbed() {
		if (gaveUp) return;
		// Error 153 and the like have a box of their own.
		var p = player(), e = document.querySelector('yt-player-interstitial-renderer');
		if (failed() || (e && e.getClientRects().length)) return giveUp(0);
		if (!p) return;
		if (!p.__tabnoError && typeof p.addEventListener === 'function') {
			p.__tabnoError = true;
			p.addEventListener('onError', function (code) { giveUp(+code || 0); });
		}
		var ended = call(p, 'getPlayerState') === 0 && !p.classList.contains('ad-showing');
		if (ended && !over) post({ type: 'next' });
		over = ended;
	}
	function giveUp(code) {
		if (gaveUp) return;
		gaveUp = true;
		post({ type: 'failed', code: code });
	}

	// ---------------------------------------------------------------- a video that broke goes on by itself

	// From Tabno Android's yt_car_gestures.js. First the stream anew, then a fresh page at the same place. A video that
	// is paused is left alone: trying again would start its sound.
	var STILL = 6;            // seconds the clock may stand while the player says it plays
	var SLOW = 15000;         // ms a new try has to bring a picture
	var GOOD = 20;            // seconds of playing after which past trouble is forgotten
	var PAGES = 2;            // fresh pages per video without that much playing in between: no loop
	var RELOADED = 'tabno-reload';
	var seen = { id: '' };     // the video looked at

	function player() {
		return document.querySelector('#movie_player');
	}
	function mainVideo() {
		return document.querySelector('#movie_player video.html5-main-video');
	}
	function call(p, name) {
		try { return typeof p[name] === 'function' ? p[name]() : undefined; } catch (err) { }
	}
	// "Something went wrong" is on the screen (YouTube puts the class on a box inside the player).
	function failed() {
		var e = document.querySelector('#movie_player .ytp-error');
		return !!e && e.getClientRects().length > 0;
	}
	function log(text) {
		post({ type: 'log', text: text });
	}
	function onError(code) {
		// Removed, private or not allowed here: nothing helps.
		seen.gone = code === 100 || code === 101 || code === 150;
		log('YouTube báo lỗi ' + code);
	}

	function tryAgain(p, why) {
		var at = Math.floor(seen.time);
		if (!seen.tried && typeof p.loadVideoById === 'function') {
			seen.tried = Date.now();
			log(why + ', tải lại luồng ở giây ' + at);
			p.loadVideoById({ videoId: seen.id, startSeconds: at });
			return;
		}
		// Not while a search is being typed: once that is over, the video is still broken and gets its turn.
		if (target || searchInput()) return;
		var last = (sessionStorage.getItem(RELOADED) || '').split(' ');
		var pages = last[0] === seen.id ? +last[1] : 0;
		if (pages >= PAGES) return;
		sessionStorage.setItem(RELOADED, seen.id + ' ' + (pages + 1));
		seen.tried = Date.now();
		log(why + ', tải lại trang ở giây ' + at);
		var u = new URL(location.href);
		u.searchParams.set('v', seen.id);
		if (seen.live) u.searchParams.delete('t');
		else u.searchParams.set('t', at + 's');
		location.replace(u.href);
	}

	function watchVideo() {
		if (location.pathname !== '/watch') return;
		var p = player(), v = mainVideo();
		if (!p || !v) return;
		if (!p.__tabnoError && typeof p.addEventListener === 'function') {
			p.__tabnoError = true;
			p.addEventListener('onError', onError);
		}
		var data = call(p, 'getVideoData') || {}, state = call(p, 'getPlayerState');
		if (!data.video_id || state === undefined) return;
		if (data.video_id !== seen.id) seen = { id: data.video_id, time: 0, clock: -1, still: 0, good: 0, tried: 0 };
		seen.live = data.isLive;

		var ad = p.classList.contains('ad-showing'), t = v.currentTime;
		if (!ad && v.readyState >= 1 && t > 0) seen.time = t;
		var broken = failed();
		if (!broken) seen.paused = state === 2;
		// By the clock, not by the pictures: with the phone locked those may stand while the sound goes on. By counting looks, not
		// by the time of day: iOS may hold our timers for a while.
		var plays = state === 1 && !v.paused, moves = plays && t !== seen.clock;
		seen.still = plays && !moves && seen.clock >= 0 ? seen.still + 1 : 0;
		seen.good = moves ? seen.good + 1 : 0;
		seen.clock = plays ? t : -1;
		if (seen.good >= GOOD && !broken) {
			seen.tried = 0;
			sessionStorage.removeItem(RELOADED);
		}
		if (seen.paused || seen.gone || !navigator.onLine) return;
		var waited = Date.now() - seen.tried;
		if (seen.tried && waited < SLOW) return;
		if (broken) tryAgain(p, 'Video lỗi');
		else if (seen.still >= STILL) tryAgain(p, 'Video đứng');
		else if (seen.tried && !seen.good && v.readyState < 2) tryAgain(p, 'Video chưa lên lại');
	}

	if (YT) {
		setInterval(function () {
			try { EMBED ? watchEmbed() : pictured() || watchVideo(); } catch (err) { }
		}, 1000);
		// What failed for want of a network gets its tries back, twice a minute at most.
		var netAt = 0;
		addEventListener('online', function () {
			if (Date.now() - netAt < 30000) return;
			netAt = Date.now();
			seen.tried = 0;
			sessionStorage.removeItem(RELOADED);
		});
		// A fresh /watch page starts muted ("tap to unmute"). In the car the video always has its sound.
		document.addEventListener('playing', function (ev) {
			var p = player(), v = ev.target;
			if (!videoId() || !p || v !== mainVideo()) return;
			if (pictured()) return hold();
			if (call(p, 'isMuted')) call(p, 'unMute');
			if (v.muted) v.muted = false;
		}, true);
	}

	// ---------------------------------------------------------------- looks

	var BAR = 56;             // the app's bar over the picture: 44 pt, more in a page that is scaled down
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
		'.ytSuggestionComponentMweb .ytSuggestionComponentText *{font-size:17px !important;line-height:22px !important}' +
		// The watch page (see mode). YouTube's menus stay usable over the picture.
		'html.tabno-video,html.tabno-video body{overflow:hidden !important;background:#000 !important}' +
		'html.tabno-video ytm-app{visibility:hidden !important}' +
		'html.tabno-video bottom-sheet-container{visibility:visible !important}' +
		'html.tabno-video #player-container-id{position:fixed !important;top:0 !important;left:0 !important;' +
		'width:100vw !important;height:100vh !important;margin:0 !important;z-index:10 !important;background:#000 !important;transform:none !important}' +
		'html.tabno-video #player-container-id .player-size{width:100vw !important;height:100vh !important;padding:0 !important;margin:0 !important}' +
		'html.tabno-video #movie_player .html5-video-container{width:100% !important;height:100% !important}' +
		'html.tabno-video #movie_player video.html5-main-video{left:0 !important;top:0 !important;width:100% !important;' +
		'height:100% !important;object-fit:contain !important}' +
		// The embedded player's sharing and suggestions over the picture.
		'html.tabno-video .fullscreen-action-menu,html.tabno-video .ytFullscreenVideoRecommendationsHost,' +
		'html.tabno-video .ytmCreatorEndscreenElement,html.tabno-video .ytmCreatorEndscreenScrim,' +
		'html.tabno-video .ytp-pause-overlay-container,html.tabno-video .ytp-pause-overlay{display:none !important}' +
		'html.tabno-cover #movie_player video.html5-main-video{object-fit:cover !important}' +
		'html.tabno-stretch #movie_player video.html5-main-video{object-fit:fill !important}' +
		// YouTube's buttons over the picture end above the app's bar; those the bar has are not there twice.
		'html.tabno-video #player-control-overlay{top:0 !important;height:calc(100vh - ' + BAR + 'px) !important}' +
		'html.tabno-video .player-controls-top,html.tabno-video .player-controls-bottom-right,' +
		'html.tabno-video #player-endscreen-container,html.tabno-video #player-cinematics-container,' +
		'html.tabno-video #player-thumbnail-overlay{display:none !important}' +
		// What to play next: only that, from edge to edge.
		'html.tabno-list #player-container-id{position:fixed !important;top:0 !important;opacity:0 !important;pointer-events:none !important}' +
		'html.tabno-list #header-bar,html.tabno-list .mobile-topbar-header-background,html.tabno-list .player-placeholder,' +
		'html.tabno-list ytm-single-column-watch-next-results-renderer>:not(.related-items-container),' +
		'html.tabno-list ytm-playlist-panel-entry-point,html.tabno-list .engagement-panel-playlist .engagement-panel-section-list-header-wrapper,' +
		'html.tabno-list .engagement-panel-playlist ytw-scrim{display:none !important}' +
		'html.tabno-list ytm-app{padding-top:0 !important}' +
		'html.tabno-list ytm-engagement-panel{position:fixed !important;top:0 !important;bottom:0 !important;left:0 !important;' +
		'right:0 !important;height:auto !important;overflow-y:auto !important;transform:none !important}' +
		'#tabno-bubble{position:fixed;left:50%;top:16px;transform:translateX(-50%);max-width:90vw;padding:8px 16px;border-radius:20px;' +
		'background:rgba(0,0,0,.8);color:#fff;font:600 18px -apple-system,sans-serif;white-space:nowrap;opacity:0;' +
		'transition:opacity .2s;pointer-events:none;z-index:2147483647}' +
		// The home page's filter chips, and the room they leave: not on a low screen (see lowScreen).
		'html.tabno-low ytm-feed-filter-chip-bar-renderer{display:none !important}' +
		'html.tabno-low .rich-grid-renderer-header{margin-bottom:0 !important}');

	// ---------------------------------------------------------------- what no event tells

	// The page's height without the keyboard, which only ever makes it lower: the most seen at this width. (The width
	// changes with the car's window and the app's zoom.)
	var LOW = 280, widthSeen = 0, tallest = 0;
	function lowScreen() {
		if (innerWidth !== widthSeen) tallest = 0;
		widthSeen = innerWidth;
		tallest = Math.max(tallest, innerHeight);
		if (document.documentElement) document.documentElement.classList.toggle('tabno-low', tallest > 0 && tallest < LOW);
	}
	if (YT) addEventListener('resize', lowScreen);

	var last = '', manyQualities = false;
	function tick() {
		var root = document.head || document.documentElement;
		if (!root) return; // before the page's first tag
		if (!css.isConnected) root.appendChild(css);
		if (target && !current()) {
			// Search mode left, the sign-in went a step on.
			target = null;
			post({ type: 'keyboard', open: false });
		}
		trackButtons();
		if (YT) lowScreen();
		if (!document.body) return;
		var known = window.ytcfg && ytcfg.get && ytcfg.get('LOGGED_IN');
		var now = mode(), p = now && player();
		if (now && qualities().length) manyQualities = true;
		hold();
		var v = EMBED && mainVideo();
		var state = {
			type: 'state', path: location.pathname, mode: now,
			playing: !!p && call(p, 'getPlayerState') === 1,
			captions: p ? captions() : '', qualities: manyQualities, video: pictured(), at: SHARP ? startAt() : 0,
			height: v ? v.videoHeight : 0,
			signedIn: YT && (typeof known === 'boolean' ? known : /(^|; )(SAPISID|__Secure-3PAPISID)=/.test(document.cookie))
		};
		var text = JSON.stringify(state);
		if (text === last) return;
		last = text;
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
