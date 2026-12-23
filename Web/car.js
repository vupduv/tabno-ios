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
	var lastTouch = 0, choosing = false, onQuery = false, focusedAtTouch = null, closing = 0;
	document.addEventListener('touchstart', function (ev) {
		var t = ev.target;
		lastTouch = Date.now();
		choosing = !!t.closest && !!t.closest('.ytSuggestionComponentMweb') && !t.closest(KEEP);
		onQuery = !!t.closest && !!t.closest('ytm-mobile-topbar-renderer .search-bar-text');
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
		if (Date.now() - lastTouch >= AFTER_TOUCH || choosing) return;
		// As with the app's button: typing starts a new search. YouTube fills its box in a moment.
		if (onQuery && isSearch(e)) {
			onQuery = false;
			setTimeout(function () { if (target === e && e.value) e.select(); }, 150);
		}
		open(e);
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
		if (!target || isSearch(target) || !visible(target)) return;
		// With the button that goes on, where both fit.
		var next = [].filter.call(document.querySelectorAll('#identifierNext,#passwordNext,button[type=submit]'), visible)[0];
		var top = target.getBoundingClientRect().top, end = next ? next.getBoundingClientRect().bottom : 0;
		if (end > top && end - top <= innerHeight) scrollBy(0, (top + end - innerHeight) / 2);
		else target.scrollIntoView({ block: 'center' });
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
		// A long text: what was typed last is what must be seen. Not every browser goes along with a caret set by script.
		if (caret === text.length && e.tagName === 'INPUT') e.scrollLeft = e.scrollWidth;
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
				if (e.value) e.select(); // the last search: typing starts a new one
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

	var hushed = null;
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
		next: function () { rowBeside(1); },
		previous: function () { rowBeside(-1); },
		playHere: playHere,
		bar: function (shown) { document.documentElement.classList.toggle('tabno-bar', shown === 'true'); },
		// While the app listens to the driver, and if nothing came of it.
		hush: function () {
			var v = mainVideo();
			hushed = v && !v.paused ? v : null;
			if (hushed) call(player(), 'pauseVideo');
		},
		unhush: function () {
			if (hushed && hushed === mainVideo()) call(player(), 'playVideo');
			hushed = null;
		}
	};

	// ---------------------------------------------------------------- the car's next and previous buttons

	// YouTube's mobile page answers the car's play, pause and seek, but for every video it says that it has no next or
	// previous one. It has: its own buttons over the picture. (Not the player's nextVideo(): that leaves a mix or
	// playlist for a recommendation.)
	var BUTTONS = '#player-control-container .player-middle-controls-prev-next-button';
	function playerButton(n) {
		var b = document.querySelectorAll(BUTTONS)[n];
		return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' ? b : null;
	}
	// After an ad YouTube now and then leaves out all its buttons. Then the list's own row next to the one that plays;
	// without a list what YouTube suggests first. (nextVideo() does nothing on the mobile page.) False: nowhere to go.
	function rowBeside(step) {
		var id = videoId(), rows = [].slice.call(document.querySelectorAll('ytm-playlist-panel-video-renderer a[href*="/watch"]'));
		// A row has two links, picture and words.
		var ids = [], links = [];
		rows.forEach(function (a) {
			var v = new URL(a.href).searchParams.get('v');
			if (ids[ids.length - 1] !== v) { ids.push(v); links.push(a); }
		});
		var a = ids.indexOf(id) >= 0 && links[ids.indexOf(id) + step];
		if (!a && step > 0) a = document.querySelector('.related-items-container a[href*="/watch"]');
		if (a) a.click();
		return !!a;
	}
	function inAd() { return !!document.querySelector('#movie_player.ad-showing'); }
	var TRACK = {
		nexttrack: function () {
			var b = playerButton(1), id = videoId();
			if (b) b.click();
			else if (inAd() || document.querySelector(BUTTONS)) return; // the last one
			// No button, or one that does nothing.
			setTimeout(function () { if (id && videoId() === id && !inAd()) rowBeside(1); }, b ? 1500 : 0);
		},
		previoustrack: function () {
			var b = playerButton(0), v = document.querySelector('#movie_player video');
			if (b) b.click();
			else if (!inAd() && !document.querySelector(BUTTONS) && rowBeside(-1)) return;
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
		return r >= FIT_MIN; // a film wider than the window is what filling is for
	}
	function isPlaying(p) {
		var v = mainVideo(), state = call(p, 'getPlayerState');
		// 3: loading, after a seek say. During an ad before the video the state is -1.
		return !!v && !v.ended && (state === 1 || state === 3 || (p.classList.contains('ad-showing') && !v.paused));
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
		root.classList.toggle('tabno-results', location.pathname === '/results');
		var on = now === 'video' && fit !== 0 && fitSuits();
		root.classList.toggle('tabno-cover', on && fit === 1);
		root.classList.toggle('tabno-stretch', on && fit === 2);
		if (on && fit === 2) {
			var v = mainVideo(), r = v && v.videoHeight ? v.videoWidth / v.videoHeight / (innerWidth / innerHeight) : 1;
			root.style.setProperty('--tabno-stretch', 'scale(' + Math.max(1, 1 / r) + ',' + Math.max(1, r) + ')');
		}
		if (changed) {
			var p = player();
			if (p && typeof p.setInternalSize === 'function') try { p.setInternalSize(); } catch (err) { }
		}
		showState(now);
		return now;
	}

	// What the picture itself does not tell: that it is still loading, or why there is none. YouTube says the latter on
	// its own page, which is out of sight.
	function trouble() {
		var p = player(), v = mainVideo();
		if (!p) return '';
		if (failed()) {
			var e = p.querySelector('.ytp-error-content-wrap-reason');
			return (e ? e.textContent : '').split(/\s*\(|\s*Tìm hiểu thêm/)[0].trim() || 'Video này bị lỗi';
		}
		var r = call(p, 'getPlayerResponse'), is = r && r.playabilityStatus;
		if (!is || !is.status || is.status === 'OK' || (v && v.currentTime > 0)) return '';
		return is.reason || 'Không phát được video này';
	}
	function showState(now) {
		var root = document.documentElement, p = player(), v = mainVideo();
		var note = now === 'video' ? trouble() : '';
		if (!note) root.removeAttribute('data-tabno-note');
		else if (root.getAttribute('data-tabno-note') !== note) root.setAttribute('data-tabno-note', note);
		var state = p && call(p, 'getPlayerState'); // 2: paused, 5: waits for a tap
		root.classList.toggle('tabno-wait', now === 'video' && !note &&
			(!v || (!v.ended && v.readyState < 3 && state !== 2 && state !== 5)));
		root.classList.toggle('tabno-paused', !!v && v.paused);
		root.classList.toggle('tabno-live', !!(p && (call(p, 'getVideoData') || {}).isLive));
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
	var QUALITIES = { auto: 'Tự động', large: '480p', hd720: '720p', hd1080: '1080p', medium: '360p' }; // in the order of the taps
	var quality = 'auto';
	function qualities() {
		var p = player(), have = p && call(p, 'getAvailableQualityLevels') || [];
		var some = Object.keys(QUALITIES).filter(function (q) { return q !== 'auto' && have.indexOf(q) >= 0; });
		return some.length > 1 ? ['auto'].concat(some) : [];
	}
	// What iOS really plays, whatever was asked for.
	function shownNow() {
		var v = mainVideo();
		return v && v.videoHeight ? ' · đang phát ' + v.videoHeight + 'p' : '';
	}
	function nextQuality() {
		var p = player(), all = qualities();
		if (!all.length) {
			if (EMBED) say('Chất lượng: Tự động' + shownNow());
			return;
		}
		quality = all[(all.indexOf(quality) + 1) % all.length];
		try { p.setPlaybackQualityRange(quality, quality); } catch (err) { }
		say('Chất lượng: ' + QUALITIES[quality] + (EMBED ? shownNow() : ''));
	}

	// A mix or playlist has its list in a panel of its own, which may be closed or not built yet. Until it is there the
	// related videos are kept back; after a while they are better than nothing.
	var PLAYING_ROW = 'html.tabno-list .engagement-panel-playlist ytm-playlist-panel-video-renderer' +
		':is([aria-selected="true"],.ytmPlaylistPanelVideoRendererV2Selected,[selected],.selected)';
	function openPanel(id, tries) {
		var rows = document.querySelector('.engagement-panel-playlist .engagement-panel-content-wrapper');
		var entry = document.querySelector('ytm-playlist-panel-entry-point.entry-point-showing');
		var now = document.querySelector(PLAYING_ROW), there = !!now && now.getBoundingClientRect().height > 0;
		var wanted = listFor === id && tries <= 25;
		document.documentElement.classList.toggle('tabno-panel', wanted && !there && !!entry && tries <= 12);
		if (!wanted) return;
		if (there) {
			now.scrollIntoView({ block: 'start' });
			return;
		}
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
	// After an ad before the video YouTube may never build its buttons over the picture. A tap then pauses and plays.
	function noButtons() {
		var p = player(), box = document.querySelector('#player-control-container');
		if (!p || !box || !mainVideo() || p.classList.contains('ad-showing') || trouble()) return false;
		return !box.querySelector('.player-control-play-pause-icon') || getComputedStyle(box).display === 'none';
	}
	var tapAt = null;
	if (YT) document.addEventListener('touchstart', function (ev) {
		var t = ev.touches[0], on = ev.target.closest && ev.target.closest('#player-container-id');
		tapAt = on && ev.touches.length === 1 && document.documentElement.classList.contains('tabno-video') && noButtons() ?
			{ x: t.clientX, y: t.clientY, id: videoId() } : null;
	}, { capture: true, passive: true });
	if (YT) document.addEventListener('touchend', function (ev) {
		var from = tapAt, t = ev.changedTouches[0];
		tapAt = null;
		if (!from || Math.abs(t.clientX - from.x) > 10 || Math.abs(t.clientY - from.y) > 10) return;
		var was = call(player(), 'getPlayerState');
		setTimeout(function () {
			var p = player(), state = p && call(p, 'getPlayerState');
			// Not if YouTube has answered the tap by itself, with its buttons or without.
			if (!noButtons() || from.id !== videoId() || state !== was || (state !== 1 && state !== 2)) return;
			call(p, state === 1 ? 'pauseVideo' : 'playVideo');
			say(state === 1 ? 'Tạm dừng' : 'Phát tiếp');
		}, 500);
	}, { capture: true, passive: true });
	if (YT) ['loadedmetadata', 'resize', 'play', 'pause', 'waiting', 'playing', 'seeking', 'seeked', 'ended'].forEach(function (type) {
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
	// A white icon of 24x24: YouTube's own come over the network, late or never.
	function icon(path) {
		return 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' +
			'<path fill="#fff" d="' + path + '"/></svg>') + '")';
	}
	var css = document.createElement('style');
	css.textContent =
		'*,*::before,*::after{-webkit-tap-highlight-color:transparent !important}' + (!YT ? '' :
		// Invisible rather than display:none: its tabs still take our clicks.
		'ytm-pivot-bar-renderer{visibility:hidden !important;pointer-events:none !important}' +
		'ytm-app{padding-bottom:0 !important}' +
		// No speech recognition in a web view.
		'ytm-mobile-topbar-renderer .ytSearchboxComponentVoiceSearchWrapper,' +
		'ytm-mobile-topbar-renderer .mobile-topbar-header-voice-search-button{display:none !important}' +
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
		// Not object-fit:fill: the iPhone's player leaves the picture as it was.
		'html.tabno-stretch #movie_player video.html5-main-video{transform:var(--tabno-stretch) !important;transform-origin:50% 50% !important}' +
		// Still loading: a ring around the place of the play button, not for the blink of a seek. And why there is no picture.
		'@keyframes tabno-turn{to{transform:rotate(360deg)}}@keyframes tabno-show{from{opacity:0}}' +
		'html.tabno-wait::before{content:"";position:fixed;left:calc(50vw - 40px);top:calc(50vh - 40px);width:80px;height:80px;box-sizing:border-box;' +
		'border:3px solid rgba(255,255,255,.2);border-top-color:#fff;border-radius:50%;z-index:20;pointer-events:none;' +
		'animation:tabno-turn 1s linear infinite,tabno-show .15s .5s backwards}' +
		'html[data-tabno-note]::after{content:attr(data-tabno-note);position:fixed;top:0;left:0;right:0;height:calc(100vh - ' + BAR + 'px);' +
		'box-sizing:border-box;padding:0 24px;display:flex;align-items:center;justify-content:center;text-align:center;color:#fff;' +
		'font:600 17px/24px -apple-system,sans-serif;z-index:20;pointer-events:none}' +
		// Not display:none: see failed().
		'html.tabno-video #movie_player .ytp-error{opacity:0 !important}' +
		'html.tabno-video :is(.ytBigboardStoryboardHost,.ytp-unmute,.ytp-spinner,.player-controls-spinner,' +
		'player-user-edu-tooltip,ytw-player-seek-overlay,.ytPlayerProgressBarHeatseekerContainer,.ytp-paid-content-overlay,.ytp-ce-element,' +
		'.iv-branding,.annotation,.ytp-cards-teaser,.ytp-suggested-action){display:none !important}' +
		// An ad: its skip button above the bar and high enough for a finger, that it is one at the left, nothing else.
		'html.tabno-video :is(.ytp-ad-player-overlay-top-bar-gradients,.ytp-ad-player-overlay-layout__player-card-container,.ytp-ad-avatar-lockup-card,.ytp-ad-preview-image,' +
		'.ytp-ad-preview-image-modern){display:none !important}' +
		'html.tabno-video :is(.ytp-ad-skip-button-container,.ytp-skip-ad-button,.ytp-ad-preview-container,.ytp-preview-ad){' +
		'bottom:' + (BAR + 8) + 'px !important;right:12px !important;margin:0 !important}' +
		'html.tabno-video :is(.ytp-ad-skip-button-modern,.ytp-skip-ad-button){display:flex !important;align-items:center !important;height:48px !important;padding:0 20px !important;' +
		'border:0 !important;border-radius:10px !important;background:#272727 !important;color:#fff !important;opacity:1 !important;' +
		'font:600 17px/48px -apple-system,sans-serif !important}' +
		'html.tabno-video .ytp-ad-skip-button-icon-modern{display:flex !important;margin:0 0 0 6px !important}' +
		'html.tabno-video :is(.ytp-skip-ad-button__text,.ytp-ad-skip-button-text){font:inherit !important;color:inherit !important}' +
		'html.tabno-video :is(.ytp-ad-player-overlay-instream-info,.ytp-ad-player-overlay-layout__ad-info-container){left:12px !important;bottom:' + (BAR + 18) + 'px !important}' +
		// Captions: one dark box of two lines at most, the last two. On top while the app's bar and YouTube's buttons are there,
		// if the window is too low for all of them.
		'html.tabno-video #ytp-caption-window-container{top:0 !important;left:12px !important;width:calc(100% - 24px) !important;height:100% !important;' +
		'box-sizing:border-box;padding:12px 0;display:flex !important;flex-direction:column;justify-content:flex-end;align-items:center}' +
		'html.tabno-video.tabno-bar #ytp-caption-window-container{padding-bottom:' + (BAR + 26) + 'px}' +
		'html.tabno-video .caption-window{position:static !important;width:auto !important;max-width:100%;height:auto !important;margin:0 !important;' +
		'border:0 !important;padding:0 !important;transform:none !important;background:none !important;pointer-events:none !important}' +
		'html.tabno-video .captions-text{display:flex !important;flex-direction:column;justify-content:flex-end;box-sizing:border-box;' +
		'max-height:calc(2.6em + 8px);padding:4px 10px;border-radius:8px;overflow:hidden;background:rgba(15,15,15,.75);' +
		'font:600 calc(9px + 2.4vw)/1.3 -apple-system,sans-serif !important}' +
		'html.tabno-video .captions-text:empty{display:none !important}' +
		'html.tabno-video .caption-visual-line{flex:none;display:block !important}' +
		'html.tabno-video .ytp-caption-segment{display:inline !important;padding:0 !important;background:none !important;color:#fff !important;' +
		'font:inherit !important;text-shadow:none !important}' +
		'@media (max-height:320px),(max-height:360px) and (min-width:500px){' +
		'html.tabno-video.tabno-bar #ytp-caption-window-container{justify-content:flex-start}}' +
		// YouTube's buttons over the picture: previous, play and next in the middle, the time right above the app's bar.
		'html.tabno-video #player-control-overlay{top:0 !important;height:100vh !important}' +
		'html.tabno-video :is(.player-controls-top,.player-controls-bottom-right,#player-endscreen-container,#player-cinematics-container,' +
		'#player-thumbnail-overlay){display:none !important}' +
		'html.tabno-video .player-controls-background{background:linear-gradient(transparent calc(100% - 150px),rgba(0,0,0,.6)) !important}' +
		'html.tabno-video .player-controls-middle .icon-button{width:56px !important;height:56px !important;margin:0 !important;padding:0 !important;' +
		'border-radius:50% !important;background:rgba(15,15,15,.6) center/32px no-repeat !important;background-image:' +
		icon('M7 6h2v12H7zm3.5 6 7.5 6V6z') + ' !important}' +
		'html.tabno-video .player-controls-middle-core-buttons>:last-child .icon-button{background-image:' + icon('M6 18l7.5-6L6 6zM15 6h2v12h-2z') + ' !important}' +
		'html.tabno-video .player-controls-middle .icon-button.player-control-play-pause-icon{width:72px !important;height:72px !important;margin:0 28px !important;' +
		'background-size:44px !important;background-image:' + icon('M6.5 5h4v14h-4zm7 0h4v14h-4z') + ' !important}' +
		'html.tabno-paused .player-controls-middle .icon-button.player-control-play-pause-icon.player-control-play-pause-icon{background-image:' +
		icon('M8 5v14l11-7z') + ' !important}' +
		'html.tabno-video .player-controls-middle .icon-button:active{background-color:#3f3f3f !important}' +
		'html.tabno-video .player-controls-middle .icon-button>*{visibility:hidden !important}' +
		'html.tabno-video .player-controls-middle .icon-disable{opacity:.35 !important}' +
		// The time that passed, the line, how long it is. The line takes touches 22 px up and down.
		'html.tabno-video .watch-page-progress-bar{left:72px !important;right:72px !important;bottom:44px !important;height:44px !important}' +
		'html.tabno-live .watch-page-progress-bar.watch-page-progress-bar{left:124px !important;right:16px !important}' +
		// While a finger is on the line: only the time it would go to, large.
		'html.tabno-video :is(yt-player-storyboard,.ytPlayerStoryboardHost,.ytPlayerStoryboardMetadata){position:static !important;transform:none !important;background:none !important}' +
		'html.tabno-video .ytPlayerStoryboardHost>:not(.ytPlayerStoryboardMetadata),html.tabno-video .ytPlayerStoryboardMetadata>:not(.ytPlayerStoryboardTimestamp){display:none !important}' +
		'html.tabno-video .ytPlayerStoryboardTimestamp{position:fixed !important;left:0 !important;right:0 !important;top:calc(50vh - 24px) !important;margin:0 auto !important;' +
		'width:120px !important;padding:0 !important;border-radius:10px;background:#272727 !important;color:#fff !important;text-align:center !important;' +
		'font:600 24px/48px -apple-system,sans-serif !important}' +
		'html.tabno-video .ytProgressBarLineProgressBarLine{height:4px !important;border-radius:2px;overflow:hidden}' +
		'html.tabno-video :is(.ytProgressBarLineProgressBarPlayed,.ytProgressBarPlayheadProgressBarPlayheadDot){background:#ff453a !important}' +
		'html.tabno-video .ytProgressBarPlayheadProgressBarPlayheadDot{width:16px !important;height:16px !important}' +
		'html.tabno-video .player-controls-bottom-left{left:12px !important;right:12px !important;bottom:44px !important;height:44px !important;' +
		'pointer-events:none !important}' +
		'html.tabno-video :is(.ytwPlayerTimeDisplayHost,.ytwPlayerTimeDisplayTimeChunks,.ytwPlayerTimeDisplayTimeChunks>div){' +
		'flex:1 1 auto;display:flex !important;justify-content:space-between;margin:0 !important;padding:0 !important;background:none !important;' +
		'color:#fff !important;font:600 14px/18px -apple-system,sans-serif !important;font-variant-numeric:tabular-nums !important;text-shadow:none !important}' +
		'html.tabno-video :is(.ytwPlayerTimeDisplayTimeDelimiter,.ytwPlayerTimeDisplayChapterText,.ytwPlayerTimeDisplayPlayerBarButton){display:none !important}' +
		'html.tabno-video .ytwPlayerTimeDisplayTimeSecond{opacity:1 !important}' +
		// What to play next: only that, from edge to edge; its rows are those of browseLooks.
		'html.tabno-list #player-container-id{position:fixed !important;top:0 !important;opacity:0 !important;pointer-events:none !important}' +
		// Its buttons turn touches on for themselves while they show: they would lie, unseen, over the first video.
		'html.tabno-list #player-container-id *{pointer-events:none !important}' +
		'html.tabno-list :is(.mobile-topbar-header-background,.player-placeholder,ytm-playlist-panel-entry-point,' +
		'ytm-single-column-watch-next-results-renderer>:not(.related-items-container),' +
		'.engagement-panel-playlist .engagement-panel-section-list-header-wrapper,.engagement-panel-playlist ytw-scrim,' +
		'.related-items-container ytm-shelf-renderer,.related-items-container ytm-rich-section-renderer,' +
		'.related-items-container ytm-related-chip-cloud-renderer){display:none !important}' +
		'html.tabno-panel .related-items-container{visibility:hidden !important}' +
		'html.tabno-list ytm-app{padding-top:0 !important}' +
		'html.tabno-list ytm-engagement-panel{position:fixed !important;top:0 !important;bottom:0 !important;left:0 !important;' +
		'right:0 !important;height:auto !important;overflow-y:auto !important;transform:none !important}' +
		'html.tabno-list ytm-engagement-panel::-webkit-scrollbar{display:none}' +
		'html.tabno-list :is(.engagement-panel-playlist,.engagement-panel-playlist .engagement-panel-section-list-background,' +
		'.engagement-panel-playlist .engagement-panel-container){background:#0f0f0f !important;border-radius:0 !important}' +
		// Whatever the window's shape: YouTube's own layout has a narrow column at the right of a wide one.
		'html.tabno-list .related-items-container{width:auto !important;max-width:none !important;margin:0 !important;' +
		'padding:0 !important;float:none !important;position:static !important}' +
		'html.tabno-list :is(ytm-single-column-watch-next-results-renderer,ytm-watch,#app,.page-container){' +
		'display:block !important;padding:0 !important;margin:0 !important;max-width:none !important}' +
		'html.tabno-list ytm-playlist-panel-video-renderer{background:none !important}' +
		PLAYING_ROW + PLAYING_ROW.slice(PLAYING_ROW.indexOf(':is(')) + '{background:#272727 !important}' +
		PLAYING_ROW + ' .YtmCompactMediaItemHeadline{color:#ff453a !important}' +
		PLAYING_ROW + ' .YtmCompactMediaItemHeadline *{color:inherit !important}' +
		'#tabno-bubble{position:fixed;left:50%;top:12px;transform:translateX(-50%);box-sizing:border-box;max-width:calc(100vw - 24px);padding:9px 16px;' +
		'border-radius:10px;background:#272727;color:#fff;font:600 17px/22px -apple-system,sans-serif;white-space:nowrap;overflow:hidden;' +
		'text-overflow:ellipsis;opacity:0;transition:opacity .15s;pointer-events:none;z-index:2147483647}' +
		// The home page's filter chips, and the room they leave: not on a low screen (see lowScreen).
		'html.tabno-low ytm-feed-filter-chip-bar-renderer{display:none !important}' +
		'html.tabno-low .rich-grid-renderer-header{margin-bottom:0 !important}') + (YT ? browseLooks() + searchLooks() + dialogLooks() : signInLooks());

	// The pages one looks through (home, results, channel, playlist, "Bạn") and what plays next: videos in rows, picture left,
	// words right. YouTube builds a row in three ways: ytm-media-item, YtmCompactMediaItem
	// and yt-lockup-view-model. Whatever these rules miss looks as YouTube made it, and still works.
	function browseLooks() {
		var IN = ':is(ytm-browse,ytm-search,.related-items-container,.engagement-panel-playlist) ';
		var ROW = IN + ':is(ytm-media-item,.YtmCompactMediaItemHost,.ytLockupViewModelHost,ytm-channel-featured-video-renderer>a)';
		var PICTURE = IN + ':is(.media-item-thumbnail-container,.YtmCompactMediaItemImage,.ytLockupViewModelContentImage)';
		var FRAME = IN + ':is(.video-thumbnail-container-large,.video-thumbnail-container-compact,.ytLockupViewModelContentImage yt-thumbnail-view-model)';
		var WORDS = IN + ':is(.media-item-details,.YtmCompactMediaItemMetadata,.ytLockupViewModelMetadata)';
		var LINK = IN + ':is(.media-item-metadata>a,.YtmCompactMediaItemMetadataContent,.ytLockupMetadataViewModelTitle,ytm-channel-featured-video-renderer>a)';
		var TITLE = IN + ':is(.media-item-headline,.YtmCompactMediaItemHeadline,.ytLockupMetadataViewModelTitle,.YtmChannelFeaturedVideoRendererTitle)';
		var BYLINE = IN + ':is(ytm-badge-and-byline-renderer,.YtmCompactMediaItemSubhead,.ytLockupMetadataViewModelMetadata yt-content-metadata-view-model)';
		var GHOST = IN + '.ytmGhostGridViewModel';
		var LISTS = ':is(.rich-grid-renderer-contents,.rich-shelf-content,ytm-item-section-renderer>lazy-list,.ytm-playlist-panel-renderer-v2>lazy-list,ytm-vertical-list-renderer,ytm-ghost-grid-view-model,yt-item-section-renderer>#contents)';
		// The header of a channel and of a playlist; that of "Bạn" has the account in it and stays.
		var HEAD = ':is(#page-header-portal-channels,ytm-browse>yt-page-header-renderer) ';
		return 'html{--tabno-w:160px;--tabno-h:90px}' +
			'@media (max-width:339px){html{--tabno-w:128px;--tabno-h:72px}}' +
			'html,body,ytm-app,ytm-browse,ytm-search{background:#0f0f0f !important}' +
			// The top bar: the app's bar has home and search. Unseen rather than gone, search() and voice.js click its buttons;
			// there while one types a search and over the results (see searchLooks).
			'#header-bar,ytm-header{visibility:hidden !important}' +
			'#header-bar .mobile-topbar-header[data-mode="searching"],#header-bar .mobile-topbar-header[data-mode="search"]{visibility:visible !important}' +
			'ytm-app.sticky-player{padding-top:0 !important}' +
			// Not for the car: Shorts, ads, menus, invitations into YouTube's own app, cards that repeat what the rows have.
			IN + ':is(grid-shelf-view-model,ytm-reel-shelf-renderer,ytm-shorts-lockup-view-model,' +
			'ad-slot-renderer,ytm-ad-slot-renderer,ytm-promoted-video-renderer,ytm-promoted-sparkles-web-renderer,' +
			'ytm-promoted-sparkles-text-search-renderer,ytm-search-sub-menu-renderer,ytm-channel-sub-menu-renderer,' +
			'.media-item-menu,.YtmCompactMediaItemMenu,.ytLockupMetadataViewModelMenuButton,.media-channel,.ytLockupMetadataViewModelAvatar,' +
			'.channel-subscribe-button,.ytCollectionsStackCollectionStack1,.ytCollectionsStackCollectionStack2,.ytBadgeShapeIcon,' +
			'.ytLockupViewModelHost>yt-touch-feedback-shape,.shelf-subtitle),ytm-search ytm-universal-watch-card-renderer,ytm-search ytm-horizontal-card-list-renderer,ytm-footer{display:none !important}' +
			// A row. The link of its words lies over all of it: no place in it does nothing or something else.
			ROW + '{display:flex !important;flex-direction:row !important;align-items:flex-start !important;position:relative !important;' +
			'width:auto !important;min-width:0 !important;max-width:100vw !important;height:calc(var(--tabno-h) + 16px) !important;box-sizing:border-box !important;margin:0 !important;' +
			'padding:8px 12px !important;overflow:hidden !important}' +
			LINK + ',' + WORDS + ',' + WORDS + ' :is(div,h3,yt-lockup-metadata-view-model){position:static !important}' +
			LINK + '::after{content:"";position:absolute;top:0;right:0;bottom:0;left:0;z-index:1}' +
			LINK + ':active::after{background:rgba(255,255,255,.12)}' +
			PICTURE + '{display:block !important;flex:0 0 var(--tabno-w) !important;width:var(--tabno-w) !important;margin:0 !important;padding:0 !important}' +
			FRAME + '{width:var(--tabno-w) !important;height:var(--tabno-h) !important;flex:0 0 var(--tabno-w) !important;margin:0 !important;' +
			'padding:0 !important;border:0 !important;border-radius:8px !important;overflow:hidden !important;position:relative !important}' +
			IN + '.stacked{border:0 !important}' +
			WORDS + '{display:flex !important;flex-direction:row !important;flex:1 1 0 !important;min-width:0 !important;margin:0 0 0 12px !important;padding:0 !important}' +
			IN + ':is(.media-item-info,.media-item-metadata,.media-item-metadata>a,.YtmCompactMediaItemMetadataContent,yt-lockup-metadata-view-model,' +
			'.ytLockupMetadataViewModelTextContainer){flex:1 1 0 !important;min-width:0 !important;margin:0 !important;padding:0 !important}' +
			IN + '.ytLockupMetadataViewModelHeadingReset{margin:0 !important;padding:0 !important}' +
			TITLE + '{display:-webkit-box !important;-webkit-box-orient:vertical !important;-webkit-line-clamp:2 !important;overflow:hidden !important;' +
			'max-height:44px !important;margin:0 !important;padding:0 !important;font-size:17px !important;line-height:22px !important;' +
			'font-weight:600 !important;letter-spacing:0 !important;color:#fff !important}' +
			// Whose, how often seen, since when: one line, cut where it ends.
			BYLINE + '{display:block !important;margin:4px 0 0 !important;padding:0 !important;max-height:none !important;overflow:hidden !important;' +
			'white-space:nowrap !important;text-overflow:ellipsis !important;font-size:14px !important;line-height:18px !important;' +
			'font-weight:400 !important;color:#aaa !important;opacity:1 !important}' +
			BYLINE + ' *{display:inline !important;margin:0 !important;padding:0 !important;white-space:nowrap !important;font-size:14px !important;line-height:18px !important;color:#aaa !important;opacity:1 !important}' +
			WORDS + ' ytm-badge-and-byline-renderer~ytm-badge-and-byline-renderer{display:none !important}' +
			BYLINE + ' :is(c3-icon,svg,.ytContentMetadataViewModelMetadataRowWrapBadges,.ytContentMetadataViewModelBadge){display:none !important}' +
			BYLINE + ' :is(.ytmBadgeAndBylineRendererSeparator,.ytContentMetadataViewModelDelimiter){margin:0 4px !important}' +
			IN + ':is(.YtmCompactMediaItemByline+.YtmCompactMediaItemByline,.YtmCompactMediaItemByline+.YtmCompactMediaItemStats,' +
			'.YtmCompactMediaItemStats~.YtmCompactMediaItemStats,.ytLockupMetadataViewModelMetadata .ytContentMetadataViewModelMetadataRow+.ytContentMetadataViewModelMetadataRow)' +
			'::before{content:" \\2022  " !important;white-space:pre}' +
			// How long, or how many: on the picture.
			IN + ':is(.ytBadgeShapeThumbnailBadge,.radioBottomOverlayHost){background:rgba(0,0,0,.8) !important;border-radius:4px !important}' +
			IN + '.radioBottomOverlayHost{height:20px !important;padding:0 4px !important;margin:0 !important;right:4px !important;bottom:4px !important}' +
			IN + '.radioBottomOverlayText{margin:0 !important}' +
			IN + '.radioBottomOverlayC3Icon{display:none !important}' +
			IN + ':is(.ytBadgeShapeThumbnailBadge .ytBadgeShapeText,.radioBottomOverlayText,.radioBottomOverlayText *){font-size:13px !important;line-height:18px !important;font-weight:600 !important;color:#fff !important}' +
			IN + '.YtmChannelFeaturedVideoRendererTitle{flex:1 1 0 !important;margin:0 0 0 12px !important}' +
			// Rows stay still: YouTube plays a muted bit of the one in the middle. Hidden, it does not even load it.
			IN + 'ytm-video-preview{display:none !important}' +
			// A channel among the results: its round picture in the middle of the frame.
			IN + '[data-has-subscribe-button=true] .video-thumbnail-img{width:calc(var(--tabno-h) - 10px) !important;height:calc(var(--tabno-h) - 10px) !important}' +
			// Two across where there is room.
			IN + ':is(ytm-rich-item-renderer,ytm-video-with-context-renderer,ytm-compact-video-renderer,ytm-compact-playlist-renderer,' +
			'ytm-compact-radio-renderer,ytm-playlist-panel-video-renderer,ytm-compact-channel-renderer,ytm-channel-featured-video-renderer,yt-lockup-view-model){display:block !important;width:auto !important;' +
			'min-width:0 !important;margin:0 !important;padding:0 !important;border:0 !important}' +
			IN + LISTS + '{display:block !important;margin:0 !important;padding:0 !important;overflow:visible !important}' +
			IN + 'yt-item-section-renderer>#contents>*{margin:0 !important;padding:0 !important}' +
			'@media (min-width:700px){' + IN + LISTS + '{display:grid !important;grid-template-columns:repeat(2,minmax(0,1fr)) !important}' +
			IN + LISTS + '>:is(ytm-ghost-grid-view-model,ytm-rich-section-renderer,ytm-continuation-item-renderer,ytm-shelf-renderer,.spinner){grid-column:1/-1;justify-self:stretch}' +
			IN + LISTS + '>.spinner{justify-self:center}}' +
			// YouTube's grey rows while it loads, where the real ones will be.
			GHOST + 'GhostCardLayout{display:flex !important;margin:0 !important;padding:8px 12px !important}' +
			GHOST + 'Thumbnail{flex:0 0 var(--tabno-w) !important;width:var(--tabno-w) !important;height:var(--tabno-h) !important;padding:0 !important;border-radius:8px !important}' +
			GHOST + 'Details{flex:1 1 0 !important;min-width:0 !important;margin:0 0 0 12px !important;padding:0 !important}' +
			GHOST + 'DetailsTextShell{margin:0 !important}' +
			GHOST + 'ChannelAvatar{display:none !important}' +
			GHOST + 'GhostColor{background:#272727 !important}' +
			// What rows stand in.
			IN + ':is(ytm-section-list-renderer,ytm-item-section-renderer,yt-item-section-renderer,ytm-shelf-renderer,ytm-rich-section-renderer,' +
			'.rich-section-content,.tab-content,.ytSectionListRendererContents,yt-section-list-renderer){margin:0 !important;padding:0 !important;border:0 !important}' +
			IN + '.shelf-header{padding:0 12px !important;margin:0 !important}' +
			IN + '.shelf-header-endpoint{padding:0 !important;margin:0 !important;min-height:44px;align-items:center !important}' +
			IN + '.shelf-title{margin:0 !important;font-size:17px !important;line-height:44px !important;font-weight:600 !important;color:#fff !important;' +
			'display:block !important;max-height:none !important;white-space:nowrap !important;overflow:hidden !important;text-overflow:ellipsis !important}' +
			IN + '.rich-shelf-header{height:44px !important;margin:0 !important;padding:0 12px !important;align-items:center !important}' +
			IN + ':is(.rich-shelf-title,.rich-shelf-title *){margin:0 !important;padding:0 !important;font-size:17px !important;line-height:22px !important;font-weight:600 !important;color:#fff !important}' +
			// Chips: they scroll away with the page.
			IN + ':is(ytm-rich-grid-renderer>div:not(.spinner),.rich-grid-renderer-header){margin:0 !important;padding:0 !important;position:static !important}' +
			IN + 'ytm-feed-filter-chip-bar-renderer{position:static !important;height:52px !important;background:#0f0f0f !important;transform:none !important}' +
			IN + '.chip-bar-contents{height:52px !important;padding:4px 12px !important;box-sizing:border-box !important}' +
			IN + ':is(.more-drawer,ytm-chip-divider-renderer){display:none !important}' +
			IN + 'ytm-chip-cloud-chip-renderer{height:44px !important;margin:0 8px 0 0 !important;padding:0 !important}' +
			IN + ':is(.chip-container,.ytChipShapeChip){height:44px !important;box-sizing:border-box !important;margin:0 !important;padding:0 16px !important;border:0 !important;' +
			'border-radius:10px !important;background:#272727 !important}' +
			IN + ':is(.selected .chip-container,.ytChipShapeActive){background:#ff453a !important}' +
			IN + ':is(.chip-container *,.ytChipShapeText){font-size:15px !important;line-height:20px !important;font-weight:600 !important;color:#fff !important}' +
			IN + 'chip-bar-view-model{height:52px !important;padding:4px 12px !important;box-sizing:border-box !important;margin:0 !important}' +
			IN + ':is(chip-view-model,chip-shape,.ytChipShapeButtonReset){height:44px !important}' +
			IN + 'yt-item-section-renderer>#header{display:none !important}' +
			// A channel's or playlist's name, one line of it, and "play all" where there is that.
			HEAD + '.ytPageHeaderViewModelHost{padding:0 !important}' +
			HEAD + '.ytPageHeaderViewModelContent{padding:0 12px !important;margin:0 !important}' +
			HEAD + '.ytPageHeaderViewModelContent>*{display:flex !important;align-items:center !important;min-height:52px}' +
			HEAD + ':is(.ytPageHeaderViewModelBackground,.ytPageHeaderViewModelBannerContainer,.ytPageHeaderViewModelHeadlineImage,' +
			'.ytPageHeaderViewModelContentMetadata,.ytPageHeaderViewModelDescription,.ytPageHeaderViewModelAttribution,' +
			'yt-flexible-actions-view-model button,.ytFlexibleActionsViewModelActionIconOnlyButton){display:none !important}' +
			HEAD + ':is(.ytPageHeaderViewModelHeadline,.ytPageHeaderViewModelHeadlineInfo){margin:0 !important;padding:0 !important;min-width:0 !important}' +
			HEAD + ':is(.ytPageHeaderViewModelHeadline,.ytPageHeaderViewModelHeadline>.ytPageHeaderViewModelHeadlineInfo){display:block !important;flex:1 1 0 !important;width:auto !important}' +
			HEAD + '.ytPageHeaderViewModelHeadline~.ytPageHeaderViewModelHeadlineInfo{flex:0 0 auto !important;width:auto !important}' +
			HEAD + 'yt-flexible-actions-view-model,' + HEAD + 'yt-flexible-actions-view-model *{margin:0 !important}' +
			HEAD + '.ytFlexibleActionsViewModelAction{padding:0 !important}' +
			HEAD + 'yt-flexible-actions-view-model a{height:44px !important;margin:0 0 0 12px !important;padding:0 16px !important;border-radius:10px !important;' +
			'background:#ff453a !important;color:#fff !important;font-size:15px !important;font-weight:600 !important}' +
			HEAD + 'yt-flexible-actions-view-model a c3-icon{margin:0 6px 0 0 !important}' +
			HEAD + '.ytPageHeaderViewModelTitle{display:block !important;max-width:100% !important;max-height:none !important;margin:0 !important;overflow:hidden !important;' +
			'white-space:nowrap !important;text-overflow:ellipsis !important}' +
			HEAD + '.ytPageHeaderViewModelTitle *{font-size:20px !important;line-height:28px !important;font-weight:600 !important;color:#fff !important;white-space:nowrap !important}' +
			// A channel's tabs.
			IN + ':is(.single-column-browse-results-tab-bar,.single-column-browse-results-tabs,.tabGroupShapeTabs,yt-tab-shape){height:44px !important;border:0 !important;box-shadow:none !important}' +
			IN + '.ytTabShapeTab{font-size:15px !important;font-weight:600 !important;color:#aaa !important}' +
			IN + '.ytTabShapeTabSelected{color:#fff !important}' +
			IN + ':is(.tabGroupShapeSlider,.ytTabShapeTabBarSelected){background:#ff453a !important}' +
			// A home page without a watched video yet: the search box and what YouTube says about it.
			IN + ':is(.search-bar-entry-point-top-image,.search-bar-entry-point-more-drawer-button,.search-bar-entry-point-voice-search-button){display:none !important}' +
			IN + 'ytm-search-bar-entry-point-view-model{padding:12px !important;margin:0 !important}' +
			IN + '.search-bar-entry-point-buttons{width:auto !important;margin:0 !important;padding:0 !important;align-self:stretch}' +
			IN + '.search-bar-entry-point-primary-button{height:44px !important;margin:0 !important;border-radius:10px !important;background:#272727 !important}' +
			IN + '.search-bar-entry-point-text{font-size:17px !important;color:#aaa !important}' +
			IN + ':is(.feed-nudge-wrapper,ytm-feed-nudge-renderer,.feed-nudge-content-wrapper){background:none !important;border:0 !important}' +
			IN + ':is(.feed-nudge-title,.feed-nudge-title *){font-size:20px !important;line-height:26px !important;font-weight:600 !important;color:#fff !important}' +
			IN + ':is(.feed-nudge-subtitle,.feed-nudge-subtitle *){font-size:14px !important;line-height:18px !important;color:#aaa !important}' +
			// "Bạn" before the sign-in: what it is for, and the button.
			IN + ':is(.sign-in-header,.promo-img){display:none !important}' +
			IN + 'ytm-sign-in-promo-with-background-renderer{display:flex !important;flex-direction:column;align-items:center;justify-content:center;' +
			'min-height:100vh;box-sizing:border-box;padding:12px !important;background:#0f0f0f !important}' +
			IN + 'ytm-promo{display:block !important;background:none !important;text-align:center}' +
			IN + ':is(.promo-title,.promo-title *){font-size:20px !important;line-height:26px !important;font-weight:600 !important;color:#fff !important}' +
			IN + ':is(.promo-subtitle,.promo-subtitle *){font-size:14px !important;line-height:18px !important;color:#aaa !important}' +
			IN + '.sign-in-link{margin:8px 0 0 !important}' +
			IN + '.sign-in-link a{height:48px !important;padding:0 28px !important;border-radius:10px !important;background:#ff453a !important;color:#fff !important}' +
			IN + '.sign-in-link a *{font-size:17px !important;line-height:22px !important;font-weight:600 !important;color:#fff !important}';
	}

	// Search mode: a page of its own over YouTube's, which YouTube only does by half. Its header slides away on a scrolled
	// page (.out) and took the box along, so the inner part is pinned, not the header. The box, and rows under it.
	function searchLooks() {
		var MODE = '#header-bar .mobile-topbar-header[data-mode="searching"]', ROW = MODE + ' .ytSuggestionComponentMweb';
		var RESULTS = '#header-bar .mobile-topbar-header[data-mode="search"]';
		return MODE + '{position:fixed !important;top:0 !important;right:0 !important;bottom:0 !important;left:0 !important;display:block !important;' +
			'visibility:visible !important;height:auto !important;padding:0 !important;background:#0f0f0f !important;pointer-events:auto !important}' +
			MODE + ' .mobile-topbar-back-arrow{position:absolute !important;top:4px !important;left:0 !important;width:52px !important;height:44px !important;' +
			'display:flex !important;align-items:center !important;justify-content:center !important;padding:0 !important;color:#fff !important}' +
			MODE + ' yt-searchbox{position:absolute !important;top:4px !important;left:52px !important;right:12px !important;width:auto !important;' +
			'height:44px !important;margin:0 !important;padding:0 !important}' +
			MODE + ' .ytSearchboxComponentInputWrapper{width:100% !important;height:44px !important}' +
			MODE + ' .ytSearchboxComponentInputBox{flex:1 1 auto !important;min-width:0 !important;height:44px !important;box-sizing:border-box !important;' +
			'padding:0 0 0 12px !important;border:0 !important;border-radius:10px !important;background:#272727 !important}' +
			MODE + ' .ytSearchboxComponentSearchForm{flex:1 1 auto !important;min-width:0 !important}' +
			MODE + ' .ytSearchboxComponentInput{height:44px !important;font-size:17px !important;line-height:22px !important;color:#fff !important;' +
			'caret-color:#ff453a;text-overflow:clip !important}' +
			MODE + ' .ytSearchboxComponentInput::placeholder{color:#aaa !important}' +
			MODE + ' .ytSearchboxComponentInput::selection{background:#ff453a !important;color:#fff !important}' +
			// The keyboard has that key.
			MODE + ' .ytSearchboxComponentSearchButton{display:none !important}' +
			MODE + ' .ytSearchboxComponentClearButton{width:44px !important;height:44px !important;padding:0 !important;color:#aaa !important}' +
			MODE + ' .ytSearchboxComponentClearButtonIcon{width:20px !important;height:20px !important;color:#aaa !important}' +
			MODE + ' .ytSearchboxComponentSuggestionsContainer{position:fixed !important;top:52px !important;right:0 !important;bottom:0 !important;' +
			'left:0 !important;width:auto !important;max-height:none !important;margin:0 !important;padding:0 !important;overflow-x:hidden !important;' +
			'overflow-y:auto !important;background:#0f0f0f !important}' +
			// The text in line with what is typed above it.
			ROW + '{display:flex !important;align-items:center !important;height:44px !important;min-height:44px !important;box-sizing:border-box !important;' +
			'padding:0 12px 0 52px !important;border:0 !important;background:none !important;color:#fff !important}' +
			ROW + ':active{background:#3f3f3f !important}' +
			ROW + ' .ytSuggestionComponentText{flex:1 1 auto !important;min-width:0 !important;height:44px !important;padding:0 0 0 12px !important;' +
			'display:flex !important;align-items:center !important}' +
			ROW + ' .ytSuggestionComponentLeftContainer{flex:1 1 auto !important;min-width:0 !important;overflow:hidden !important}' +
			ROW + ' .ytSuggestionComponentLeftContainer>span{display:block !important;overflow:hidden !important;white-space:nowrap !important;' +
			'text-overflow:ellipsis !important}' +
			ROW + ' .ytSuggestionComponentText *{font-size:17px !important;line-height:22px !important;color:#fff !important}' +
			ROW + ' .ytSuggestionComponentBold{font-weight:600 !important}' +
			ROW + ' .ytSuggestionComponentQueryBuilderButton{width:44px !important;height:44px !important;padding:0 !important;justify-content:center !important;' +
			'background:none !important;color:#aaa !important}' +
			ROW + ' .ytSuggestionComponentQueryBuilderButtonIcon{padding:0 !important;color:#aaa !important}' +
			// Removing an old search, pictures: nothing for the road.
			ROW + ' .ytSuggestionComponentRemoveLink,' + ROW + ' .ytSuggestionComponentThumbnailContainer{display:none !important}' +
			// The results page: only what was searched for (after a voice search: what was understood), at the top of the page
			// and gone with it. A tap searches anew.
			'html.tabno-results #header-bar{position:absolute !important;top:0 !important;height:56px !important;background:#0f0f0f !important}' +
			'html.tabno-results ytm-app{padding-top:56px !important}' +
			RESULTS + '{display:block !important;height:56px !important;padding:6px 12px !important;box-sizing:border-box !important;background:#0f0f0f !important}' +
			RESULTS + ' ytm-home-logo,' + RESULTS + ' .mobile-topbar-header-content>:not(.search-bar),' +
			RESULTS + ' .search-filter-icon{display:none !important}' +
			RESULTS + ' .mobile-topbar-header-content{display:block !important;width:auto !important;height:44px !important;margin:0 !important;padding:0 !important}' +
			RESULTS + ' .search-bar{display:block !important;width:auto !important;height:44px !important;margin:0 !important;padding:0 !important;' +
			'border-radius:10px !important;background:#272727 !important}' +
			RESULTS + ' .search-bar-text{display:flex !important;align-items:center !important;width:100% !important;height:44px !important;margin:0 !important;padding:0 12px !important;' +
			'transform:none !important;font-size:17px !important;line-height:22px !important;color:#fff !important;text-align:left !important;white-space:nowrap !important;' +
			'overflow:hidden !important;text-overflow:ellipsis !important}' +
			RESULTS + ' .search-bar:active{background:#3f3f3f !important}' +
			// "Did you mean": a row for a finger.
			'.YtmSearchQueryCorrectionHost,.YtmSearchQueryCorrectionHost *{font-size:17px !important;line-height:22px !important;color:#aaa !important}' +
			'.YtmSearchQueryCorrectionHost a,.YtmSearchQueryCorrectionHost a *{color:#fff !important;font-style:normal !important;font-weight:600 !important}' +
			'.YtmSearchQueryCorrectionHost a{display:inline-block !important;padding:11px 0 !important}';
	}

	// YouTube's menus, dialogs and messages. All fit a low window, scroll inside, and leave some of the page free: a
	// touch there closes them.
	function dialogLooks() {
		var SHEET = '.ytSpecBottomSheetLayoutContainer';
		return SHEET + '{display:flex !important;flex-direction:column !important;max-height:calc(100vh - 56px) !important;margin-bottom:8px !important;' +
			'border-radius:10px !important;background:#272727 !important;box-shadow:none !important}' +
			SHEET + ' .ytSpecBottomSheetLayoutHeaderWrapper{border:0 !important}' +
			SHEET + ' .ytSpecBottomSheetLayoutContentWrapper{flex:0 1 auto !important;min-height:0 !important;overflow-y:auto !important}' +
			SHEET + ' .ytSpecBottomSheetLayoutSubtitle{font-size:14px !important;line-height:18px !important;color:#aaa !important}' +
			'ytm-menu-item .menu-item-button{min-height:44px !important;font-size:17px !important;line-height:22px !important;color:#fff !important}' +
			'ytm-menu-item .menu-item-button:hover{background:none !important}' +
			'ytm-menu-item .menu-item-button:active{background:#3f3f3f !important}' +
			'.dialog-container .dialog,.eom-dialog-container .dialog{max-height:calc(100vh - 16px) !important;max-width:calc(100vw - 24px) !important;overflow-y:auto !important;' +
			'box-sizing:border-box !important;border-radius:10px !important;box-shadow:none !important}' +
			'.ytSpecDialogLayoutHost{max-width:calc(100vw - 24px) !important;max-height:calc(100vh - 16px) !important;background:#272727 !important}' +
			'.ytSpecDialogLayoutContainer{padding-bottom:12px !important}' +
			'.ytSpecDialogLayoutDialogHeaderContainer{padding:12px 16px 8px !important}' +
			'.ytSpecDialogLayoutContentInner{padding:0 16px !important}' +
			'.ytSpecDialogLayoutFooterContainer{padding:12px 16px 0 !important}' +
			'.dialog-buttons button,.ytSpecDialogLayoutButton button{min-height:44px !important;font-size:17px !important}' +
			// Above the header; over the picture: above it, and above the app's bar.
			'.dialog-container,.eom-dialog-container,html.tabno-video bottom-sheet-container{z-index:20 !important}' +
			'html.tabno-video .dialog-container,html.tabno-video .eom-dialog-container{visibility:visible !important}' +
			'html.tabno-video ' + SHEET + '{margin-bottom:' + (BAR + 8) + 'px !important;max-height:calc(100vh - ' + (BAR + 56) + 'px) !important}' +
			// Messages: at the page's lower edge, where YouTube's hidden tab bar was.
			'.ytSnackbarContainerSnackbarContainer{bottom:8px !important}' +
			// "Better in the app", Premium.
			'ytm-mealbar-promo-renderer,ytm-app-promo-renderer{display:none !important}';
	}

	// Google's sign-in: the input and its button in one look, also above the keyboard. By ids; the classes are Google's
	// of the day (logo, a "scroll down" button over the form, "forgot your email?") and only cost some room when they change.
	function signInLooks() {
		return '@media (max-height:420px){#headingText{font-size:22px !important;line-height:28px !important;margin-top:0 !important}' +
			'#headingSubtext,.Wf6lSd,.r7fnGb{display:none !important}}' +
			'@media (max-height:240px){#identifierNext,#passwordNext{margin-bottom:0 !important}.dMNVAe{display:none !important}}';
	}

	// ---------------------------------------------------------------- what no event tells

	// The page's height without the keyboard, which only ever makes it lower: the most seen at this width. (The width
	// changes with the car's window and the app's zoom.)
	var LOW = 280, widthSeen = 0, tallest = 0, videoAt = 0;
	function lowScreen() {
		// A video's page is higher by the app's bar, and for a moment after it.
		if (document.documentElement && document.documentElement.classList.contains('tabno-video')) videoAt = Date.now();
		if (Date.now() - videoAt < 1000) return;
		if (innerWidth !== widthSeen) tallest = 0;
		widthSeen = innerWidth;
		// In a page's first second the window may still be as high as for the video before it; no keyboard that early.
		tallest = performance.now() < 1000 ? innerHeight : Math.max(tallest, innerHeight);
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
			playing: !!p && isPlaying(p),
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
	// Back to a page kept in memory: it has told its state long ago, and the app has another page's.
	addEventListener('pageshow', function (ev) {
		if (!ev.persisted) return;
		last = '';
		tick();
	});

	addEventListener('load', function () {
		var asked = 0;
		try {
			asked = +sessionStorage.getItem(FLAG) || 0;
			sessionStorage.removeItem(FLAG);
		} catch (err) { }
		if (Date.now() - asked < 15000) search(true);
	});
})();
