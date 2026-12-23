// The driver's voice to YouTube's own voice search. The app records (the car's microphone, its audio session) and hands
// the sound over; YouTube's page believes it is the microphone, asks Google and opens the results itself.
(function () {
	if (window.__tabnoVoice || !/(^|\.)youtube\.com$/.test(location.hostname)) return;
	var BUTTON = '.ytSearchboxComponentVoiceSearchWrapper button,.mobile-topbar-header-voice-search-button button,.search-bar-entry-point-voice-search-button';
	var DIALOG = 'ytm-voice-search-dialog-renderer';
	var RATE = 16000;
	var on = false, ready = false, stream = null, waiting = [], ctx = null, out = null, next = 0, look = 0, last = '', opened = false;

	function post(state, text) {
		try { webkit.messageHandlers.tabno.postMessage({ type: 'voice', state: state, text: text || '' }); } catch (err) { }
	}
	function fake() {
		var track = { kind: 'audio', readyState: 'live', enabled: true, stop: function () { track.readyState = 'ended'; } };
		return { active: true, getTracks: function () { return [track]; }, getAudioTracks: function () { return [track]; }, getVideoTracks: function () { return []; } };
	}

	if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: {}, configurable: true });
	var media = navigator.mediaDevices, realGet = media.getUserMedia;
	media.getUserMedia = function (c) {
		if (on && c && c.audio && !c.video) return Promise.resolve(stream = fake());
		return realGet ? realGet.call(media, c) : Promise.reject(new DOMException('', 'NotAllowedError'));
	};
	var Audio = window.AudioContext || window.webkitAudioContext, proto = Audio.prototype;
	while (proto && !Object.prototype.hasOwnProperty.call(proto, 'createMediaStreamSource')) proto = Object.getPrototypeOf(proto);
	var realSource = proto.createMediaStreamSource;
	proto.createMediaStreamSource = function (s) {
		if (!stream || s !== stream) return realSource.call(this, s);
		ctx = this;
		out = ctx.createGain();
		next = 0;
		if (ctx.state !== 'running') ctx.resume();
		return out;
	};
	function play(samples) {
		if (ctx.state === 'closed') return;
		var b = ctx.createBuffer(1, samples.length, RATE), d = b.getChannelData(0), n = ctx.createBufferSource();
		for (var i = 0; i < samples.length; i++) d[i] = samples[i] / 32768;
		n.buffer = b;
		n.connect(out);
		next = Math.max(next, ctx.currentTime + 0.05);
		n.start(next);
		next += b.duration;
	}

	// YouTube's beeps: they would ask for the audio session while the app records.
	var realPlay = HTMLMediaElement.prototype.play;
	HTMLMediaElement.prototype.play = function () {
		if (on && /\/s\/search\/audio\//.test(this.currentSrc || this.src)) return Promise.resolve();
		return realPlay.apply(this, arguments);
	};

	// YouTube's own answer, before its page moves on to the results.
	addEventListener('voice-search-complete', function (ev) {
		if (!on) return;
		var a = ev.detail && ev.detail.kpa && ev.detail.kpa.navigationAction;
		end('done', a && a.searchEndpoint && a.searchEndpoint.query);
	}, true);

	function end(state, text) {
		on = false;
		clearInterval(look);
		waiting = [];
		post(state, text);
	}
	function text(d, name) {
		var e = d.querySelector(name);
		return e ? e.textContent : '';
	}
	function watch() {
		var d = document.querySelector(DIALOG);
		if (!d) {
			if (opened) end(location.pathname === '/results' ? 'done' : 'closed');
			return;
		}
		opened = true;
		var mic = d.querySelector('.voice-search-mic-container');
		if (mic && mic.classList.contains('voice-search-mic-state-try-again')) return end('failed', text(d, '.voice-search-prompt'));
		// Only now does the page pass the sound on; what was said before waits here.
		if (!ready && out && mic && mic.classList.contains('voice-search-mic-state-listening')) {
			ready = true;
			post('listening');
			waiting.splice(0).forEach(play);
		}
		var heard = (text(d, '.voice-search-transcription-high') + ' ' + text(d, '.voice-search-transcription-low')).replace(/\s+/g, ' ').trim();
		if (heard && heard !== last) post('heard', last = heard);
	}

	window.__tabnoVoice = {
		// False: no such button on this page, the app listens itself.
		start: function () {
			var b = document.querySelector(BUTTON);
			if (!b) return false;
			on = true; opened = ready = false; last = ''; waiting = []; ctx = out = stream = null;
			clearInterval(look);
			look = setInterval(watch, 100);
			b.click();
			return true;
		},
		// 16 kHz, 16 bit, one channel, little-endian, in base64.
		feed: function (base64) {
			if (!on) return;
			var s = atob(base64), n = s.length >> 1, a = new Int16Array(n);
			for (var i = 0; i < n; i++) a[i] = s.charCodeAt(2 * i) | s.charCodeAt(2 * i + 1) << 8;
			if (ready) play(a); else waiting.push(a);
		},
		stop: function () {
			on = false;
			clearInterval(look);
			if (location.hash === '#voice-search') history.back();
		}
	};
})();
