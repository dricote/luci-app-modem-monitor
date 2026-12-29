'use strict';
'require view';
'require dom';
'require fs';
'require poll';
'require form';
'require ui';

/*
 * SPDX-License-Identifier: Apache-2.0
 *
 * luci-app-modem-monitor v1.6.0 - LuCI page "Status -> 4G Modem"
 *
 * Reads /tmp/modem-monitor/status.json, history.csv and the persistent event
 * log (/etc/modem-monitor/events.log) written by the modem-monitor service,
 * and configures the service (UCI modem-monitor).
 *
 * Modem management: requests are written to /tmp/modem-monitor/request and
 * executed by the service (the only process talking to the modem); the result
 * is read from /tmp/modem-monitor/result.json. SMS and USSD work the same way;
 * the stored messages are read from /tmp/modem-monitor/sms.json. The saved PIN and APN password
 * (/etc/modem-monitor/settings) are shown hidden, with a button to reveal them.
 *
 * The service writes its messages in English; they are translated here with
 * the templates in DAEMON_MSGS.
 */

var STATUS = '/tmp/modem-monitor/status.json';
var HISTORY = '/tmp/modem-monitor/history.csv';
var EVENTS = '/etc/modem-monitor/events.log';
var REQUEST = '/tmp/modem-monitor/request';
var RESULT = '/tmp/modem-monitor/result.json';
var SETTINGS = '/etc/modem-monitor/settings';
var SMSF = '/tmp/modem-monitor/sms.json';

var LTE_NAMES = { 1: '2100', 3: '1800', 5: '850', 7: '2600', 8: '900', 20: '800', 28: '700', 38: '2600 TDD', 40: '2300 TDD', 41: '2500 TDD' };

/*
 * Messages produced by the service, with %s for the variable parts. They are
 * matched against the English text and rebuilt with the translated template;
 * the variable parts are translated too (they may be messages themselves).
 * More specific templates go first.
 */
var DAEMON_MSGS = [
	/* watchdog state */
	_('Recovering: %s (waiting for the result)'),
	_('Recovering: %s'),
	_('SIM locked (%s): enter the PIN in Modem management'),
	_('Boot: waiting for wwan to come up (%s)'),
	_('No traffic (%s/%s)'),
	_('No recovery: repeating the sequence in %s s'),
	_('Modem management: %s'),
	/* management progress */
	_('%s (%s s of %s)'),
	_('applying APN %s'),
	_('applying %s with bands %s'),
	_('no traffic: restoring %s with bands %s'),
	/* watchdog / management events */
	_('No traffic on wwan (%s failures): renew wwan'),
	_('No traffic on wwan %s min after boot: watchdog activated'),
	_('Connection recovered after: %s'),
	_('Management: APN changed to %s (%s, authentication %s)'),
	_('Management: no traffic with APN %s within %s s: %s restored'),
	_('Management: network mode %s, LTE bands %s'),
	_('Management: no traffic in %s with bands %s within %s s: previous settings restored'),
	/* management results */
	_('APN applied: wwan has traffic with %s'),
	_('No traffic with %s: %s restored and the connection is back'),
	_('No traffic with %s: %s restored, but there is no traffic yet (the watchdog takes over)'),
	_('Applied: wwan has traffic in %s with bands %s'),
	_('Mode %s'),
	/* SMS and USSD */
	_('sending SMS to %s'),
	_('sending USSD code %s'),
	_('SMS sent to %s'),
	_('The modem did not send the SMS: %s'),
	_('Messages deleted: %s'),
	_('Deleted %s, could not delete %s'),
	_('USSD answer: %s'),
	_('No USSD answer: %s'),
	/* SMS commands (the more specific ones first) */
	_('SMS command from %s not run: the message could not be deleted'),
	_('SMS command with a wrong key from %s'),
	_('SMS commands locked for %s min after %s wrong keys'),
	_('SMS command from %s: %s'),
	_('SMS command carried out: %s')
];

/* English source of each template, in the same order (needed to match) */
var DAEMON_SRC = [
	'Recovering: %s (waiting for the result)',
	'Recovering: %s',
	'SIM locked (%s): enter the PIN in Modem management',
	'Boot: waiting for wwan to come up (%s)',
	'No traffic (%s/%s)',
	'No recovery: repeating the sequence in %s s',
	'Modem management: %s',
	'%s (%s s of %s)',
	'applying APN %s',
	'applying %s with bands %s',
	'no traffic: restoring %s with bands %s',
	'No traffic on wwan (%s failures): renew wwan',
	'No traffic on wwan %s min after boot: watchdog activated',
	'Connection recovered after: %s',
	'Management: APN changed to %s (%s, authentication %s)',
	'Management: no traffic with APN %s within %s s: %s restored',
	'Management: network mode %s, LTE bands %s',
	'Management: no traffic in %s with bands %s within %s s: previous settings restored',
	'APN applied: wwan has traffic with %s',
	'No traffic with %s: %s restored and the connection is back',
	'No traffic with %s: %s restored, but there is no traffic yet (the watchdog takes over)',
	'Applied: wwan has traffic in %s with bands %s',
	'Mode %s',
	'sending SMS to %s',
	'sending USSD code %s',
	'SMS sent to %s',
	'The modem did not send the SMS: %s',
	'Messages deleted: %s',
	'Deleted %s, could not delete %s',
	'USSD answer: %s',
	'No USSD answer: %s',
	'SMS command from %s not run: the message could not be deleted',
	'SMS command with a wrong key from %s',
	'SMS commands locked for %s min after %s wrong keys',
	'SMS command from %s: %s',
	'SMS command carried out: %s'
];

/* Fixed messages of the service (translated as a whole) */
var DAEMON_FIXED = {
	'Starting': _('Starting'),
	'Disabled': _('Disabled'),
	'OK': _('OK'),
	'No coverage: waiting for network registration': _('No coverage: waiting for network registration'),
	'Coverage recovered: checking traffic': _('Coverage recovered: checking traffic'),
	'renew wwan': _('renew wwan'),
	'restart the modem radio': _('restart the modem radio'),
	'restart the modem': _('restart the modem'),
	'reboot the router': _('reboot the router'),
	'usb0 does not exist': _('usb0 does not exist'),
	'wwan has no IP': _('wwan has no IP'),
	'no ping reply': _('no ping reply'),
	'reconnecting with the new APN': _('reconnecting with the new APN'),
	'waiting for traffic with the new APN': _('waiting for traffic with the new APN'),
	'no traffic with the new APN: restoring the previous one': _('no traffic with the new APN: restoring the previous one'),
	'waiting for traffic with the previous APN': _('waiting for traffic with the previous APN'),
	'waiting for traffic with the new configuration': _('waiting for traffic with the new configuration'),
	'waiting for traffic with the previous configuration': _('waiting for traffic with the previous configuration'),
	'Still no traffic: restart the modem radio (CFUN 0/1)': _('Still no traffic: restart the modem radio (CFUN 0/1)'),
	'Still no traffic: full modem restart (CFUN 1,1)': _('Still no traffic: full modem restart (CFUN 1,1)'),
	'The modem does not answer AT: USB reset': _('The modem does not answer AT: USB reset'),
	'No recovery after restarting the modem: reboot the router': _('No recovery after restarting the modem: reboot the router'),
	'Connection recovered when coverage came back': _('Connection recovered when coverage came back'),
	'Connection recovered': _('Connection recovered'),
	'Modem not registered after restarting it: waiting for coverage (the router is not rebooted)': _('Modem not registered after restarting it: waiting for coverage (the router is not rebooted)'),
	'No recovery and rebooting the router is not allowed: the sequence will be repeated later': _('No recovery and rebooting the router is not allowed: the sequence will be repeated later'),
	'Management: SIM PIN enabled (saved on the router)': _('Management: SIM PIN enabled (saved on the router)'),
	'Management: SIM PIN disabled (removed from the router)': _('Management: SIM PIN disabled (removed from the router)'),
	'Management: SIM PIN changed (saved on the router)': _('Management: SIM PIN changed (saved on the router)'),
	'Management: PIN entered on the SIM (saved on the router)': _('Management: PIN entered on the SIM (saved on the router)'),
	'The SIM rejected the saved PIN at boot: not retried (enter it in Modem management)': _('The SIM rejected the saved PIN at boot: not retried (enter it in Modem management)'),
	'Invalid IP type: nothing changed': _('Invalid IP type: nothing changed'),
	'Invalid authentication: nothing changed': _('Invalid authentication: nothing changed'),
	'Invalid APN (only letters, digits, dot, hyphen and underscore): nothing changed': _('Invalid APN (only letters, digits, dot, hyphen and underscore): nothing changed'),
	'User or password contains characters that are not allowed: nothing changed': _('User or password contains characters that are not allowed: nothing changed'),
	'Could not read the current APN from the modem: nothing changed': _('Could not read the current APN from the modem: nothing changed'),
	'No changes: the modem already has that configuration': _('No changes: the modem already has that configuration'),
	'The modem rejected the APN: nothing changed': _('The modem rejected the APN: nothing changed'),
	'The modem rejected the authentication: the APN stays as it was': _('The modem rejected the authentication: the APN stays as it was'),
	'Invalid network mode: nothing changed': _('Invalid network mode: nothing changed'),
	'Could not read the current network mode: nothing changed': _('Could not read the current network mode: nothing changed'),
	'Invalid bands: nothing changed': _('Invalid bands: nothing changed'),
	'Could not read which bands the modem supports: nothing changed': _('Could not read which bands the modem supports: nothing changed'),
	'Invalid band selection (at least one, and only bands supported by the modem): nothing changed': _('Invalid band selection (at least one, and only bands supported by the modem): nothing changed'),
	'No changes: the modem already has that mode and those bands': _('No changes: the modem already has that mode and those bands'),
	'The modem rejected the change: nothing changed': _('The modem rejected the change: nothing changed'),
	'No traffic with the new configuration: the previous one was restored and the connection is back': _('No traffic with the new configuration: the previous one was restored and the connection is back'),
	'No traffic with the new configuration: the previous one was restored, but there is no traffic yet (the watchdog takes over)': _('No traffic with the new configuration: the previous one was restored, but there is no traffic yet (the watchdog takes over)'),
	'The PIN must have 4 to 8 digits: nothing was sent to the SIM': _('The PIN must have 4 to 8 digits: nothing was sent to the SIM'),
	'The PIN can only be enabled with the SIM ready and the PIN disabled: nothing was sent': _('The PIN can only be enabled with the SIM ready and the PIN disabled: nothing was sent'),
	'PIN enabled and saved on the router: it will be entered automatically at boot': _('PIN enabled and saved on the router: it will be entered automatically at boot'),
	'The SIM rejected the PIN (one attempt used). It will not be retried': _('The SIM rejected the PIN (one attempt used). It will not be retried'),
	'The PIN is already disabled: nothing was sent': _('The PIN is already disabled: nothing was sent'),
	'PIN disabled and removed from the router': _('PIN disabled and removed from the router'),
	'The PIN must be enabled to change it: nothing was sent': _('The PIN must be enabled to change it: nothing was sent'),
	'The new PIN must have 4 to 8 digits: nothing was sent': _('The new PIN must have 4 to 8 digits: nothing was sent'),
	'PIN changed on the SIM and on the router': _('PIN changed on the SIM and on the router'),
	'The SIM rejected the current PIN (one attempt used). It will not be retried': _('The SIM rejected the current PIN (one attempt used). It will not be retried'),
	'The SIM is not asking for the PIN: nothing was sent': _('The SIM is not asking for the PIN: nothing was sent'),
	'PIN accepted and saved: the modem will register on the network in a few seconds': _('PIN accepted and saved: the modem will register on the network in a few seconds'),
	'PIN saved on the router (the SIM was not touched): it will only be used if the SIM asks for it at boot': _('PIN saved on the router (the SIM was not touched): it will only be used if the SIM asks for it at boot'),
	'Saved PIN removed from the router (the SIM was not touched)': _('Saved PIN removed from the router (the SIM was not touched)'),
	'Modem data refreshed': _('Modem data refreshed'),
	'Messages read': _('Messages read'),
	'Invalid number (3 to 20 digits, international format without +): nothing was sent': _('Invalid number (3 to 20 digits, international format without +): nothing was sent'),
	'The message is empty: nothing was sent': _('The message is empty: nothing was sent'),
	'The message contains characters that cannot be sent (only basic characters, ñ, ü, ¿ and ¡): nothing was sent': _('The message contains characters that cannot be sent (only basic characters, ñ, ü, ¿ and ¡): nothing was sent'),
	'The message is longer than 160 characters: nothing was sent': _('The message is longer than 160 characters: nothing was sent'),
	'The modem did not confirm the SMS (no answer)': _('The modem did not confirm the SMS (no answer)'),
	'Invalid message selection: nothing was deleted': _('Invalid message selection: nothing was deleted'),
	'Invalid USSD code (only digits, * and #): nothing was sent': _('Invalid USSD code (only digits, * and #): nothing was sent'),
	'No USSD answer (time limit reached)': _('No USSD answer (time limit reached)'),
	'SMS command: reboot the router': _('SMS command: reboot the router'),
	'waiting for traffic after an SMS command': _('waiting for traffic after an SMS command'),
	'SMS command key saved': _('SMS command key saved'),
	'SMS command key removed: SMS commands do not work until a new one is saved': _('SMS command key removed: SMS commands do not work until a new one is saved'),
	'Invalid key (4 to 32 letters or digits): not saved': _('Invalid key (4 to 32 letters or digits): not saved'),
	'Unknown request': _('Unknown request'),
	'Not registered': _('Not registered'),
	'Registered (home network)': _('Registered (home network)'),
	'Searching for a network': _('Searching for a network'),
	'Registration denied': _('Registration denied'),
	'Registered (roaming)': _('Registered (roaming)'),
	'No answer': _('No answer'),
	'Unknown': _('Unknown'),
	'Automatic': _('Automatic'),
	'3G only': _('3G only'),
	'4G only': _('4G only'),
	/* own context, so LuCI's general translation of "None" is not used */
	'None': _('None', 'APN authentication')
};

var DAEMON_RE = DAEMON_SRC.map(function(t) {
	return new RegExp('^' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%s/g, '(.*?)') + '$');
});

/* Translates a message written by the service */
function tr(msg, depth) {
	if (msg == null || msg === '')
		return msg;
	if (DAEMON_FIXED.hasOwnProperty(msg))
		return DAEMON_FIXED[msg];
	if ((depth || 0) > 3)
		return msg;
	for (var i = 0; i < DAEMON_RE.length; i++) {
		var m = msg.match(DAEMON_RE[i]);
		if (m) {
			var args = m.slice(1).map(function(a) { return tr(a, (depth || 0) + 1); });
			return String.prototype.format.apply(DAEMON_MSGS[i], args);
		}
	}
	return msg;
}

/* Reads the own UCI settings file: { sim: {pin}, apn: {auth,user,pass} } */
function parseSettings(txt) {
	var out = {}, sec = null;
	(txt || '').split('\n').forEach(function(l) {
		var m = l.match(/^config\s+\S+\s+'?([^'\s]+)'?/);
		if (m) { sec = m[1]; out[sec] = out[sec] || {}; return; }
		m = l.match(/^\s*option\s+(\S+)\s+'(.*)'\s*$/);
		if (m && sec) out[sec][m[1]] = m[2];
	});
	return out;
}

function hexBands(hex) {
	var v = parseInt(hex || '0', 16), out = [];
	for (var i = 0; i < 64 && v > 0; i++) {
		if (v % 2 === 1) out.push(i + 1);
		v = Math.floor(v / 2);
	}
	return out;
}

function bandsHex(list) {
	var v = 0;
	list.forEach(function(b) { v += Math.pow(2, b - 1); });
	return v.toString(16).toUpperCase();
}

var CSS = [
	'.mm-grid{display:grid;gap:1em;margin-bottom:1em;grid-template-columns:1fr}',
	'.mm-grid.c3{grid-template-columns:repeat(3,minmax(0,1fr))}',
	'.mm-grid.c2{grid-template-columns:repeat(2,minmax(0,1fr))}',
	'@media (max-width:1100px){.mm-grid.c3{grid-template-columns:repeat(2,minmax(0,1fr))}.mm-grid.c3>.mm-card:last-child{grid-column:1/-1}}',
	'@media (max-width:700px){.mm-grid.c3,.mm-grid.c2{grid-template-columns:1fr}.mm-grid.c3>.mm-card:last-child{grid-column:auto}}',
	'.mm-sep{border-top:1px solid rgba(128,128,128,.25);margin:.8em 0}',
	'.mm-foot{font-size:.85em;opacity:.7;margin:-.3em 0 1.2em}',
	'.mm-card{border:1px solid rgba(128,128,128,.35);border-radius:6px;padding:.8em 1em;background:rgba(127,127,127,.06)}',
	'.mm-card h3{margin:0 0 .7em;font-size:1.05em;font-weight:600;border:0;padding:0}',
	'.mm-card table{width:100%;margin:0}',
	'.mm-card td{padding:.25em .3em !important;border:0 !important}',
	'.mm-card td.k{opacity:.75;width:46%}',
	'.mm-hero{display:flex;align-items:center;gap:1.2em}',
	'.mm-hero .big{font-size:1.9em;font-weight:600;line-height:1.1}',
	'.mm-hero .sub{opacity:.8;margin-top:.2em}',
	'.mm-bars{display:inline-flex;align-items:flex-end;gap:5px;height:40px}',
	'.mm-bars span{width:12px;border-radius:2px;background:rgba(128,128,128,.35)}',
	'.mm-bars span.on{background:#3fb950}',
	'.mm-bars.blink span:first-child{background:#d29922;animation:mmb 1s steps(1) infinite}',
	'@keyframes mmb{50%{opacity:.15}}',
	'.mm-meter{margin-bottom:.75em}',
	'.mm-mh{display:flex;justify-content:space-between;align-items:baseline}',
	'.mm-mh span{opacity:.8}',
	'.mm-track{height:8px;border-radius:4px;background:rgba(128,128,128,.25);margin:.3em 0 .2em;overflow:hidden}',
	'.mm-fill{height:100%;border-radius:4px}',
	'.mm-q{font-size:.85em}',
	'.mm-fill.mm-ex{background:#3fb950}.mm-q.mm-ex{color:#3fb950}',
	'.mm-fill.mm-gd{background:#56d364}.mm-q.mm-gd{color:#56d364}',
	'.mm-fill.mm-ok{background:#d29922}.mm-q.mm-ok{color:#d29922}',
	'.mm-fill.mm-wk{background:#db6d28}.mm-q.mm-wk{color:#db6d28}',
	'.mm-fill.mm-bd{background:#f85149}.mm-q.mm-bd{color:#f85149}',
	'.mm-fill.mm-na{background:transparent}.mm-q.mm-na{opacity:.6}',
	'.mm-chart svg{width:100%;height:auto;display:block}',
	'.mm-chart .st{font-size:.85em;opacity:.8;margin-top:.3em}',
	'.mm-note{font-size:.85em;opacity:.7;margin-top:.4em}',
	'.mm-ok-dot{display:inline-block;width:.6em;height:.6em;border-radius:50%;margin-right:.4em;vertical-align:middle}',
	'.mm-events{margin:.6em 0 0;padding:0;list-style:none;font-size:.85em;max-height:14em;overflow:auto}',
	'.mm-events li{padding:.25em 0;border-top:1px solid rgba(128,128,128,.2)}',
	'.mm-events .t{opacity:.65;margin-right:.5em;white-space:nowrap}',
	'.mm-events .r{opacity:.6}',
	'.mm-events li.ok{color:#3fb950}',
	'.mm-events li.bad{color:#db6d28}',
	'.mm-events li.reboot{color:#f85149}',
	'.mm-mg{display:grid;gap:1em;grid-template-columns:repeat(2,minmax(0,1fr))}',
	'@media (max-width:900px){.mm-mg{grid-template-columns:1fr}}',
	'.mm-mg .mm-card h3{margin-bottom:.5em}',
	'.mm-stack{display:grid;gap:1em}',
	'.mm-cmd{display:grid;gap:1em 2em;grid-template-columns:minmax(0,2fr) minmax(0,3fr)}',
	'@media (max-width:900px){.mm-cmd{grid-template-columns:1fr}}',
	'.mm-f{display:flex;flex-wrap:wrap;gap:.5em 1em;align-items:center;margin:.35em 0}',
	'.mm-f label{min-width:9.5em;opacity:.8}',
	'.mm-f input,.mm-f select{min-width:12em}',
	'.mm-act{margin-top:.7em;display:flex;flex-wrap:wrap;gap:.5em}',
	'.mm-res{margin:0 0 1em;padding:.6em .9em;border-radius:6px;border:1px solid rgba(128,128,128,.35)}',
	'.mm-res.running{border-color:#d29922}.mm-res.ok{border-color:#3fb950}',
	'.mm-res.restored{border-color:#db6d28}.mm-res.error{border-color:#f85149}',
	'.mm-warn{color:#db6d28}',
	'.mm-bands{display:flex;flex-wrap:wrap;gap:.3em 1.1em;margin:.35em 0}',
	'.mm-bands label{white-space:nowrap;cursor:pointer}',
	'.mm-sec{display:inline-flex;gap:.5em;align-items:center}',
	'.mm-sms{width:100%;border-collapse:collapse}',
	'.mm-sms th,.mm-sms td{text-align:left;vertical-align:top;padding:.35em .4em !important;border-top:1px solid rgba(128,128,128,.2) !important}',
	'.mm-sms th{opacity:.75;font-weight:normal}',
	'.mm-sms td.c{width:1.5em}',
	'.mm-sms td.d{white-space:nowrap;opacity:.8}',
	'.mm-sms td.n{white-space:nowrap}',
	'.mm-sms td.t{white-space:pre-wrap;word-break:break-word}',
	'.mm-txt{width:100%;min-height:5.5em;box-sizing:border-box}',
	'.mm-f.mm-wide{align-items:flex-start}',
	'.mm-f.mm-wide>*:last-child{flex:1;min-width:12em}'
].join('\n');

var METRIC = {
	rsrp: { label: 'RSRP', unit: 'dBm', min: -130, max: -70,
		steps: [[-80, _('Excellent'), 'mm-ex'], [-90, _('Good'), 'mm-gd'], [-100, _('Fair'), 'mm-ok'], [-110, _('Weak'), 'mm-wk']],
		low: [_('Very weak'), 'mm-bd'] },
	rsrq: { label: 'RSRQ', unit: 'dB', min: -20, max: -3,
		steps: [[-10, _('Good'), 'mm-gd'], [-15, _('Fair'), 'mm-ok']],
		low: [_('Weak'), 'mm-bd'] },
	sinr: { label: 'SINR', unit: 'dB', min: -10, max: 30,
		steps: [[20, _('Excellent'), 'mm-ex'], [13, _('Good'), 'mm-gd'], [0, _('Fair'), 'mm-ok']],
		low: [_('Poor'), 'mm-bd'] },
	rssi: { label: 'RSSI', unit: 'dBm', min: -110, max: -50,
		steps: [[-65, _('Good'), 'mm-gd'], [-75, _('Fair'), 'mm-ok'], [-85, _('Weak'), 'mm-wk']],
		low: [_('Very weak'), 'mm-bd'] }
};

function quality(m, v) {
	if (v == null || isNaN(v))
		return [_('No data'), 'mm-na'];
	for (var i = 0; i < m.steps.length; i++)
		if (v >= m.steps[i][0])
			return [m.steps[i][1], m.steps[i][2]];
	return m.low;
}

function meter(key, v, note) {
	var m = METRIC[key];
	var q = quality(m, v);
	var pct = (v == null) ? 0 : Math.max(3, Math.min(100, (v - m.min) / (m.max - m.min) * 100));

	return E('div', { 'class': 'mm-meter' }, [
		E('div', { 'class': 'mm-mh' }, [
			E('span', {}, m.label),
			E('b', {}, (v == null) ? '—' : v + ' ' + m.unit)
		]),
		E('div', { 'class': 'mm-track' }, E('div', { 'class': 'mm-fill ' + q[1], 'style': 'width:' + pct + '%' })),
		E('div', { 'class': 'mm-q ' + q[1] }, q[0] + (note ? ' · ' + note : ''))
	]);
}

function bars(n, blink) {
	var s = [];
	for (var i = 1; i <= 3; i++)
		s.push(E('span', { 'class': (!blink && i <= n) ? 'on' : '', 'style': 'height:' + (i * 11 + 7) + 'px' }));
	return E('div', { 'class': 'mm-bars' + (blink ? ' blink' : '') }, s);
}

function row(k, v) {
	return E('tr', {}, [ E('td', { 'class': 'k' }, k), E('td', {}, (v == null || v === '') ? '—' : v) ]);
}

function card(title, children) {
	return E('div', { 'class': 'mm-card' }, [ E('h3', {}, title) ].concat(children));
}

function fmtUptime(s) {
	if (s == null) return null;
	var d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
	return (d ? d + ' d ' : '') + (d || h ? h + ' h ' : '') + m + ' min';
}

function parseHistory(txt) {
	var out = [];
	(txt || '').split('\n').forEach(function(l) {
		if (!l) return;
		var p = l.split(',');
		var f = function(x) { return (x === undefined || x === '') ? null : parseFloat(x); };
		out.push({ ts: +p[0], rsrp: f(p[1]), rsrq: f(p[2]), sinr: f(p[3]), rssi: f(p[4]) });
	});
	return out;
}

function chart(hist, key, color, note) {
	var m = METRIC[key];
	var W = 600, H = 200, L = 44, R = 8, T = 10, B = 22;
	var vals = hist.map(function(h) { return h[key]; });
	var ok = vals.filter(function(v) { return v != null; });

	var lo = m.min, hi = m.max;
	if (ok.length) {
		lo = Math.min(lo, Math.floor(Math.min.apply(null, ok) / 5) * 5);
		hi = Math.max(hi, Math.ceil(Math.max.apply(null, ok) / 5) * 5);
	}

	var x = function(i) { return L + (vals.length > 1 ? i / (vals.length - 1) : 0) * (W - L - R); };
	var y = function(v) { return T + (1 - (v - lo) / (hi - lo)) * (H - T - B); };

	var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg">';
	for (var g = 0; g <= 4; g++) {
		var gv = lo + (hi - lo) * g / 4, gy = y(gv);
		svg += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + gy + '" y2="' + gy + '" stroke="currentColor" stroke-opacity=".15"/>';
		svg += '<text x="' + (L - 6) + '" y="' + (gy + 4) + '" text-anchor="end" font-size="12" fill="currentColor" fill-opacity=".6">' + Math.round(gv) + '</text>';
	}

	var d = '', pen = false;
	vals.forEach(function(v, i) {
		if (v == null) { pen = false; return; }
		d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1) + ' ';
		pen = true;
	});
	if (d)
		svg += '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="1.8" stroke-linejoin="round"/>';

	if (hist.length > 1) {
		var span = Math.round((hist[hist.length - 1].ts - hist[0].ts) / 60);
		svg += '<text x="' + L + '" y="' + (H - 4) + '" font-size="12" fill="currentColor" fill-opacity=".6">' +
			_('%d min ago').format(span) + '</text>';
		svg += '<text x="' + (W - R) + '" y="' + (H - 4) + '" text-anchor="end" font-size="12" fill="currentColor" fill-opacity=".6">' +
			_('now') + '</text>';
	}
	svg += '</svg>';

	var box = E('div', { 'class': 'mm-chart' });
	box.innerHTML = svg;

	var st = _('No data yet');
	if (ok.length) {
		var avg = ok.reduce(function(a, b) { return a + b; }, 0) / ok.length;
		st = _('Min %s · Avg %s · Max %s %s').format(Math.min.apply(null, ok), avg.toFixed(1), Math.max.apply(null, ok), m.unit);
	}
	box.appendChild(E('div', { 'class': 'st' }, st + (note ? ' · ' + note : '')));

	return card(m.label + ' (' + m.unit + ')', [ box ]);
}

function readAll() {
	return Promise.all([
		L.resolveDefault(fs.read(STATUS), null),
		L.resolveDefault(fs.read(HISTORY), ''),
		L.resolveDefault(fs.read(EVENTS), ''),
		L.resolveDefault(fs.read(RESULT), null),
		L.resolveDefault(fs.read(SMSF), null)
	]);
}

/* ------------------------------------------------------------ management */
var ACT_TXT = {
	apn: _('APN change'), mode: _('Network mode change'), refresh: _('Refresh data'),
	pin_enable: _('Enable PIN'), pin_disable: _('Disable PIN'), pin_change: _('Change PIN'),
	pin_enter: _('Enter PIN'), pin_save: _('Save PIN without touching the SIM'), pin_forget: _('Forget saved PIN'),
	sms_refresh: _('Read messages'), sms_send: _('Send SMS'), sms_delete: _('Delete messages'), ussd: _('USSD code'),
	sms_cmd: _('SMS command'), sms_key: _('SMS command key')
};

/* Requests shown in the SMS tab (the rest are shown in Modem management) */
var SMS_ACTS = { sms_refresh: true, sms_send: true, sms_delete: true, ussd: true, sms_cmd: true, sms_key: true };

function waitTxt(s) {
	s = +s || 30;
	if (s % 60 === 0)
		return (s === 60) ? _('1 minute') : _('%d minutes').format(s / 60);
	return _('%d s').format(s);
}

/* Secret field with a Show/Hide button (like the WireGuard peer keys) */
function secret(input) {
	var b = E('button', { 'class': 'btn cbi-button', 'click': function(ev) {
		ev.preventDefault();
		input.type = (input.type === 'password') ? 'text' : 'password';
		b.textContent = (input.type === 'password') ? _('Show') : _('Hide');
	} }, _('Show'));
	return E('span', { 'class': 'mm-sec' }, [ input, b ]);
}

var RES_TXT = { running: _('In progress'), ok: _('Done'), restored: _('Previous settings restored'), error: _('Not applied') };

function simTxt(s) {
	if (s === 'READY') return _('Ready');
	if (s === 'SIM PIN') return _('Asking for the PIN');
	if (s === 'SIM PUK') return _('Locked: asking for the PUK');
	return s || null;
}

function field(label, input) {
	return E('div', { 'class': 'mm-f' }, [ E('label', {}, label), input ]);
}

function sel(opts, value) {
	return E('select', { 'class': 'cbi-input-select' }, opts.map(function(o) {
		return E('option', { 'value': o[0], 'selected': (o[0] === value) ? '' : null }, o[1]);
	}));
}

function inp(type, value, ph) {
	return E('input', { 'class': 'cbi-input-text', 'type': type, 'value': value || '', 'placeholder': ph || '', 'autocomplete': 'off' });
}

function btn(text, cls, fn) {
	return E('button', { 'class': 'btn cbi-button ' + (cls || ''), 'click': function(ev) { ev.preventDefault(); fn(); } }, text);
}

function Mgmt(st) {
	var mg = st.mgmt || {};
	var self = this;
	this.res = E('div', {});
	this.info = E('div', {});
	this.pinInfo = E('div', {});

	this.apn = inp('text', st.apn, 'internet');
	this.pdp = sel([['IP', 'IPv4'], ['IPV4V6', 'IPv4 + IPv6']], mg.pdp || 'IP');
	this.auth = sel([['0', _('None', 'APN authentication')], ['1', 'PAP'], ['2', 'CHAP']], mg.auth || '0');
	this.user = inp('text', mg.user, '');
	this.pass = inp('password', '', '');
	this.mode = sel([['03', _('4G only')], ['00', _('Automatic (4G/3G)')], ['02', _('3G only')]], mg.mode || '03');
	this.bandBox = E('div', { 'class': 'mm-bands' });
	this.bandChecks = {};
	this.buildBands(mg.lte_cap, mg.lte_bands);
	this.savedPin = E('input', { 'class': 'cbi-input-text', 'type': 'password', 'readonly': '', 'value': '', 'size': 10 });
	this.pin = inp('password', '', _('4 to 8 digits'));
	this.pinNew = inp('password', '', _('only to change it'));

	this.bEnable = btn(_('Enable PIN'), 'cbi-button-action', function() { self.pinOp('pin_enable'); });
	this.bChange = btn(_('Change PIN'), 'cbi-button-action', function() { self.pinOp('pin_change'); });
	this.bDisable = btn(_('Disable PIN'), 'cbi-button-negative', function() { self.pinOp('pin_disable'); });
	this.bEnter = btn(_('Enter PIN'), 'cbi-button-apply', function() { self.pinOp('pin_enter'); });
	this.bForget = btn(_('Forget saved PIN'), 'cbi-button-remove', function() { self.pinOp('pin_forget'); });
	this.bSave = btn(_('Save PIN without touching the SIM'), '', function() { self.pinOp('pin_save'); });
	this.bApn = btn(_('Apply to the modem'), 'cbi-button-apply', function() { self.apnOp(); });
	this.bMode = btn(_('Apply to the modem'), 'cbi-button-apply', function() { self.modeOp(); });
	this.bRefresh = btn(_('Read again'), '', function() { self.send({ action: 'refresh' }); });

	var auth = this.auth, user = this.user, pass = this.pass;
	pass.addEventListener('input', function() { self.passTouched = true; });
	var authToggle = function() {
		var on = auth.value !== '0';
		user.disabled = !on; pass.disabled = !on;
	};
	auth.addEventListener('change', authToggle);
	authToggle();

	this.node = E('div', {}, [
		this.res,
		E('div', { 'class': 'mm-mg' }, [
			card(_('Modem and SIM data'), [ this.info, E('div', { 'class': 'mm-act' }, [ this.bRefresh ]) ]),
			card(_('SIM PIN'), [
				this.pinInfo,
				this.savedRow = field(_('Saved PIN'), secret(this.savedPin)),
				field(_('Current PIN'), this.pin),
				field(_('New PIN'), this.pinNew),
				E('div', { 'class': 'mm-act' }, [ this.bEnter, this.bEnable, this.bChange, this.bDisable, this.bSave, this.bForget ]),
				E('div', { 'class': 'mm-note' }, _('Every operation sends the PIN to the SIM exactly once and is never retried automatically. A wrong PIN uses up one attempt; after 3 failures the SIM is locked with the PUK.')),
				E('div', { 'class': 'mm-note' }, _('Changing the SIM (always with the router powered off): before, you can prepare its PIN with “Save PIN without touching the SIM” and it will be entered automatically at boot; after, use “Enter PIN” if the SIM asks for it.'))
			]),
			card(_('APN'), [
				field(_('APN'), this.apn),
				field(_('IP type'), this.pdp),
				field(_('Authentication'), this.auth),
				field(_('User'), this.user),
				field(_('Password'), secret(this.pass)),
				E('div', { 'class': 'mm-act' }, [ this.bApn ]),
				this.noteApn = E('div', { 'class': 'mm-note' })
			]),
			card(_('Network mode and bands'), [
				field(_('Mode'), this.mode),
				E('div', { 'class': 'mm-f' }, [ E('label', {}, _('LTE bands')) ]),
				this.bandBox,
				E('div', { 'class': 'mm-act' }, [ this.bMode ]),
				this.noteMode = E('div', { 'class': 'mm-note' })
			])
		])
	]);
	this.update(st, null);
	this.loadSecrets();
}

/* LTE band checkboxes: the bands the modem supports, the active ones ticked */
Mgmt.prototype.buildBands = function(capHex, curHex) {
	var cap = hexBands(capHex), cur = hexBands(curHex), self = this;
	this.bandChecks = {};
	dom.content(this.bandBox, cap.length ? cap.map(function(b) {
		var c = E('input', { 'type': 'checkbox', 'checked': (cur.indexOf(b) >= 0) ? '' : null });
		self.bandChecks[b] = c;
		return E('label', {}, [ c, ' B' + b + (LTE_NAMES[b] ? ' (' + LTE_NAMES[b] + ')' : '') ]);
	}) : [ E('span', { 'class': 'mm-note' }, _('No band data yet.')) ]);
	this.capHex = capHex;
};

/* Saved PIN and password: loaded hidden into their fields */
Mgmt.prototype.loadSecrets = function() {
	var self = this;
	return L.resolveDefault(fs.read(SETTINGS), '').then(function(txt) {
		var c = parseSettings(txt);
		self.savedPin.value = (c.sim && c.sim.pin) || '';
		if (!self.passTouched)
			self.pass.value = (c.apn && c.apn.pass) || '';
	});
};

Mgmt.prototype.update = function(st, resRaw) {
	if (!st) return;
	var mg = st.mgmt || {};
	var res = null;
	try { res = resRaw ? JSON.parse(resRaw) : null; } catch (e) { }
	var busy = !!mg.busy || (res && res.state === 'running');

	dom.content(this.info, E('table', {}, [
		row(_('Modem'), [st.model, st.fw].filter(Boolean).join(' · ') || null),
		row('IMEI', mg.imei),
		row('IMSI', mg.imsi),
		row('ICCID', mg.iccid),
		row(_('Number stored on the SIM'), mg.cnum ? _('%s (as written by the operator; it may not be the real one)').format(mg.cnum) : null),
		row(_('Current APN'), st.apn ? _('%s · %s · authentication %s').format(st.apn, (mg.pdp === 'IPV4V6' ? 'IPv4 + IPv6' : 'IPv4'), tr(mg.auth_txt || 'None')) : null),
		row(_('Current network mode'), tr(mg.mode_txt))
	]));

	var lock = mg.pin_lock, sim = st.sim;
	dom.content(this.pinInfo, E('table', {}, [
		row(_('SIM state'), simTxt(sim)),
		row(_('PIN enabled'), (lock === 1) ? _('Yes') : (lock === 0) ? _('No') : null),
		row(_('PIN saved on the router'), mg.pin_saved ? _('Yes (entered automatically at boot)') : _('No')),
		mg.pin_failed ? E('tr', {}, [ E('td', { 'class': 'k' }, _('Warning')), E('td', { 'class': 'mm-warn' }, _('The SIM rejected the saved PIN at boot: it will not be retried until you enter it here.')) ]) : ''
	]));

	var w = waitTxt(mg.wait);
	this.noteApn.textContent = _('Only profile 1 (data) is changed; the modem’s IMS profile is never touched. If wwan carries no real traffic with the new APN within %s, the previous one is restored automatically.').format(w);
	this.noteMode.textContent = _('The 2G/3G bands and all other modem settings are kept. If wwan carries no real traffic within %s, the previous mode and bands are restored automatically.').format(w);
	this.waitTxt = w;
	if (mg.lte_cap && mg.lte_cap !== this.capHex)
		this.buildBands(mg.lte_cap, mg.lte_bands);
	this.savedRow.style.display = mg.pin_saved ? '' : 'none';
	if (res && res.state !== 'running' && res.id !== this.secretsId) {
		this.secretsId = res.id;
		this.loadSecrets();
	}

	var show = function(b, on) { b.style.display = on ? '' : 'none'; b.disabled = busy; };
	show(this.bEnter, sim === 'SIM PIN');
	show(this.bEnable, sim === 'READY' && lock === 0);
	show(this.bChange, sim === 'READY' && lock === 1);
	show(this.bDisable, sim === 'READY' && lock === 1);
	show(this.bForget, !!mg.pin_saved && lock !== 1);
	show(this.bSave, sim !== 'SIM PIN');
	this.pinNew.parentNode.style.display = (sim === 'READY' && lock === 1) ? '' : 'none';
	[this.bApn, this.bMode, this.bRefresh].forEach(function(b) { b.disabled = busy; });

	if (res && !SMS_ACTS[res.action])
		showResult(this.res, res);
};

/* Result banner of a request */
function showResult(node, res) {
	var when = new Date(res.ts * 1000).toLocaleTimeString();
	dom.content(node, E('div', { 'class': 'mm-res ' + res.state }, [
		E('b', {}, (ACT_TXT[res.action] || res.action) + ': ' + (RES_TXT[res.state] || res.state)),
		' · ' + tr(res.msg) + ' · ' + when
	]));
}

/* Writes a request for the service; shows "sent" in node and disables the buttons */
function sendRequest(req, node, buttons) {
	var full = { id: String(Date.now()), action: '', apn: '', pdp: '', auth: '', user: '', pass: '', mode: '', bands: '', pin: '', new: '',
		number: '', text: '', ids: '', code: '', key: '' };
	Object.keys(req).forEach(function(k) { full[k] = req[k]; });
	return fs.write(REQUEST, JSON.stringify(full)).then(function() {
		dom.content(node, E('div', { 'class': 'mm-res running' }, [
			E('b', {}, (ACT_TXT[full.action] || full.action) + ': ' + _('sent')),
			' · ' + _('the service will handle it in a few seconds.')
		]));
		buttons.forEach(function(b) { b.disabled = true; });
		return true;
	}).catch(function(e) {
		ui.addNotification(null, E('p', {}, _('Could not send the request to the service: %s').format(e)), 'danger');
		return false;
	});
}

function confirmBox(title, paras, okText, fn) {
	ui.showModal(title, paras.map(function(p) { return E('p', {}, p); }).concat([
		E('div', { 'class': 'right' }, [
			E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Cancel')), ' ',
			E('button', { 'class': 'btn cbi-button-action important', 'click': function() { ui.hideModal(); fn(); } }, okText)
		])
	]));
}

Mgmt.prototype.send = function(req) {
	return sendRequest(req, this.res,
		[this.bApn, this.bMode, this.bRefresh, this.bEnable, this.bChange, this.bDisable, this.bEnter, this.bSave, this.bForget]);
};

Mgmt.prototype.confirm = confirmBox;

Mgmt.prototype.apnOp = function() {
	var self = this, apn = this.apn.value.trim(), auth = this.auth.value;
	if (!/^[A-Za-z0-9._-]{1,63}$/.test(apn))
		return ui.addNotification(null, E('p', {}, _('Invalid APN: only letters, digits, dot, hyphen and underscore.')), 'warning');
	var user = auth === '0' ? '' : this.user.value.trim(), pass = auth === '0' ? '' : this.pass.value;
	if (!/^[A-Za-z0-9@._+-]{0,64}$/.test(user) || !/^[A-Za-z0-9@._+-]{0,64}$/.test(pass))
		return ui.addNotification(null, E('p', {}, _('User or password contains characters that are not allowed.')), 'warning');
	this.confirm(_('Apply APN to the modem'), [
		_('The APN “%s” will be applied and the modem will reconnect: the 4G connection (and any tunnel over it) will drop for a few seconds.').format(apn),
		_('If wwan carries no real traffic within %s, the current APN will be restored automatically. In the worst case it takes twice as long (test and rollback); if you are connected remotely you will lose access meanwhile and get it back at the end.').format(self.waitTxt)
	], _('Apply'), function() {
		self.send({ action: 'apn', apn: apn, pdp: self.pdp.value, auth: auth, user: user, pass: pass });
	});
};

Mgmt.prototype.modeOp = function() {
	var self = this, txt = this.mode.options[this.mode.selectedIndex].text;
	var picked = Object.keys(this.bandChecks).map(Number).filter(function(b) { return self.bandChecks[b].checked; });
	if (!picked.length && Object.keys(this.bandChecks).length)
		return ui.addNotification(null, E('p', {}, _('Tick at least one LTE band.')), 'warning');
	var bands = picked.length ? bandsHex(picked) : '';
	var list = picked.map(function(b) { return 'B' + b; }).join(', ');
	this.confirm(_('Change network mode and bands'), [
		(picked.length ? _('The modem will switch to “%s” with LTE bands %s.').format(txt, list) : _('The modem will switch to “%s”.').format(txt)) +
			' ' + _('The 4G connection (and any tunnel over it) may drop for a few seconds.'),
		_('If wwan carries no real traffic within %s, the current mode and bands will be restored automatically. If you are connected remotely you will lose access meanwhile and get it back at the end.').format(self.waitTxt)
	], _('Apply'), function() {
		self.send({ action: 'mode', mode: self.mode.value, bands: bands });
	});
};

Mgmt.prototype.pinOp = function(action) {
	var self = this, pin = this.pin.value, nw = this.pinNew.value;
	if (action !== 'pin_forget' && !/^[0-9]{4,8}$/.test(pin))
		return ui.addNotification(null, E('p', {}, _('Type the SIM’s current PIN (4 to 8 digits).')), 'warning');
	if (action === 'pin_change' && !/^[0-9]{4,8}$/.test(nw))
		return ui.addNotification(null, E('p', {}, _('Type the new PIN (4 to 8 digits).')), 'warning');
	var txt = {
		pin_enable: [ _('The PIN will be enabled on the SIM and saved on the router, which will enter it automatically at every boot.'),
			_('Important: with the PIN enabled, do firmware upgrades locally (after an upgrade modem-monitor is not installed until you reinstall it, so nobody would enter the PIN).') ],
		pin_change: [ _('The SIM PIN and the one saved on the router will be changed.') ],
		pin_disable: [ _('The SIM PIN will be disabled and removed from the router.') ],
		pin_enter: [ _('The PIN will be entered on the SIM and saved on the router for the next boots.') ],
		pin_save: [ _('This PIN will be saved on the router without sending it to the SIM. It will only be used if a SIM asks for a PIN at boot (a single attempt).') ],
		pin_forget: [ _('The PIN saved on the router will be removed. The SIM is not touched.') ]
	}[action];
	if (action !== 'pin_forget' && action !== 'pin_save')
		txt = txt.concat([ _('The PIN is sent only once: if it is wrong one attempt is used up (after 3 failures the SIM asks for the PUK).') ]);
	this.confirm(ACT_TXT[action], txt, ACT_TXT[action], function() {
		self.send({ action: action, pin: pin, new: nw });
		self.pin.value = ''; self.pinNew.value = '';
	});
};

/* ------------------------------------------------------------ SMS */
/*
 * The sms_tool shipped with OpenWrt sends one SMS of up to 160 basic (GSM 7-bit)
 * characters. Besides printable ASCII it can send ñ, ü, ¿ and ¡ (the service
 * passes them as Latin-1); other accents are removed here (á -> a) and anything
 * else is refused.
 */
var SMS_EXTRA = 'ñü¿¡';

function smsPrepare(txt) {
	var t = Array.from((txt || '').replace(/\r/g, '')).map(function(c) {
		return (SMS_EXTRA.indexOf(c) >= 0) ? c : c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
	}).join('');
	var bad = [];
	Array.from(t).forEach(function(c) {
		if (!/[\n\x20-\x7e]/.test(c) && SMS_EXTRA.indexOf(c) < 0 && bad.indexOf(c) < 0)
			bad.push(c);
	});
	var ext = (t.match(/[\[\]{}\\^~|]/g) || []).length;
	return { text: t, len: t.length + ext, bad: bad };
}

/* Joins the parts of long messages and sorts them, newest first */
function smsGroups(msgs) {
	var map = {}, out = [];
	(msgs || []).forEach(function(m) {
		if (m.error) {
			out.push({ idx: [ m.index ], sender: '', ts: '', text: _('Message that could not be decoded'), parts: null });
			return;
		}
		var key = (m.total > 1) ? m.sender + '|' + m.reference + '|' + m.total : null;
		if (key && map[key]) {
			map[key].parts.push(m);
			map[key].idx.push(m.index);
			return;
		}
		var g = { idx: [ m.index ], sender: m.sender, ts: m.timestamp, total: m.total || 1, parts: [ m ] };
		if (key) map[key] = g;
		out.push(g);
	});
	out.forEach(function(g) {
		if (!g.parts) return;
		g.parts.sort(function(a, b) { return (a.part || 0) - (b.part || 0); });
		g.text = g.parts.map(function(p) { return p.content; }).join('');
		g.missing = (g.total > 1 && g.parts.length < g.total);
	});
	out.sort(function(a, b) { return (b.ts || '').localeCompare(a.ts || ''); });
	return out;
}

function Sms() {
	var self = this;
	this.res = E('div', {});
	this.mem = E('div', { 'class': 'mm-note' });
	this.list = E('div', {});
	this.sentBox = E('div', {});
	this.title = E('h3', {}, _('Received messages'));
	this.checks = {};
	this.lastRaw = null;

	this.number = inp('text', '', '34600123456');
	this.text = E('textarea', { 'class': 'cbi-input-textarea mm-txt', 'rows': 4 });
	this.count = E('div', { 'class': 'mm-note' });
	this.code = inp('text', '', '*111#');
	this.cmdInfo = E('div', {});
	this.key = E('input', { 'class': 'cbi-input-text', 'type': 'password', 'value': '', 'placeholder': _('4 to 32 letters or digits'), 'autocomplete': 'off' });

	this.bRead = btn(_('Read now'), '', function() { self.send({ action: 'sms_refresh' }); });
	this.bDelSel = btn(_('Delete selected'), 'cbi-button-negative', function() { self.delOp(false); });
	this.bDelAll = btn(_('Delete all'), 'cbi-button-negative', function() { self.delOp(true); });
	this.bSend = btn(_('Send'), 'cbi-button-apply', function() { self.sendOp(); });
	this.bUssd = btn(_('Send code'), 'cbi-button-action', function() { self.ussdOp(); });
	this.bKey = btn(_('Save key'), 'cbi-button-apply', function() { self.keyOp(false); });
	this.bKeyDel = btn(_('Remove key'), 'cbi-button-remove', function() { self.keyOp(true); });

	this.text.addEventListener('input', function() { self.updateCount(); });
	this.key.addEventListener('input', function() { self.keyTouched = true; });
	this.updateCount();

	this.node = E('div', {}, [
		this.res,
		E('div', { 'class': 'mm-stack' }, [
		/* full width: received messages and, below them, the ones sent */
		E('div', { 'class': 'mm-card' }, [
			this.title, this.mem, this.list,
			E('div', { 'class': 'mm-act' }, [ this.bRead, this.bDelSel, this.bDelAll ]),
			this.sentBox
		]),
		/* two short forms side by side */
		E('div', { 'class': 'mm-mg' }, [
			card(_('Send SMS'), [
				field(_('Number'), this.number),
				E('div', { 'class': 'mm-f mm-wide' }, [ E('label', {}, _('Message')), this.text ]),
				this.count,
				E('div', { 'class': 'mm-act' }, [ this.bSend ]),
				E('div', { 'class': 'mm-note' }, _('Number in international format without +, for example 34600123456. Short service numbers (fewer than 6 digits) go as they are.')),
				E('div', { 'class': 'mm-note' }, _('One SMS of up to 160 basic characters. Besides ñ, ü, ¿ and ¡, accents are removed (á becomes a) and other special characters cannot be sent. This is a limit of sms_tool.'))
			]),
			card(_('USSD code'), [
				field(_('Code'), this.code),
				E('div', { 'class': 'mm-act' }, [ this.bUssd ]),
				E('div', { 'class': 'mm-note' }, _('The answer from the operator appears at the top of this tab. Some codes change services on your line: only send codes you know. In “4G only” mode some operators do not answer USSD codes.'))
			])
		]),
		/* full width: settings on the left, list of commands on the right */
		card(_('SMS commands'), [
			E('div', { 'class': 'mm-cmd' }, [
				E('div', {}, [
					this.cmdInfo,
					field(_('Access key'), secret(this.key)),
					E('div', { 'class': 'mm-act' }, [ this.bKey, this.bKeyDel ]),
					E('div', { 'class': 'mm-note', 'style': 'margin-top:.8em' }, _('The command SMS is deleted from the SIM before it is carried out, so it never runs twice. Messages already on the SIM when the service starts are never run. After 3 wrong keys, commands are locked for 30 minutes. Every command is written to the event log.')),
					E('div', { 'class': 'mm-note' }, _('Messages are read every “SMS read interval” seconds (every minute if it is 0), so a command can take that long to be carried out. Turn the commands on and add the authorized numbers below, then press “Save & Apply”.'))
				]),
				E('div', {}, [
					E('div', { 'class': 'mm-note', 'style': 'margin-top:0' }, _('Send “key command” from an authorized number, for example: 1234 STATUS. Upper and lower case are the same, and the answer comes back in the language of the command.')),
					cmdTable()
				])
			])
		])
		])
	]);
}

/* Table of SMS commands (Spanish / English / what it does) */
function cmdTable() {
	var rows = [
		[ 'ESTADO', 'STATUS', _('Coverage, operator, band, data, wwan IP, time connected and watchdog') ],
		[ 'WIREGUARD', 'WIREGUARD', _('When each WireGuard tunnel last had contact with its server') ],
		[ 'INCIDENCIAS', 'EVENTS', _('The last watchdog events, summarized') ],
		[ 'SISTEMA', 'SYSTEM', _('Time on, free memory, load and free flash of the router') ],
		[ 'TRAFICO', 'TRAFFIC', _('Data received and sent over 4G since the interface came up') ],
		[ 'CLIENTES', 'CLIENTS', _('Devices connected by WiFi and active on the LAN') ],
		[ 'BANDAS', 'BANDS', _('Allowed LTE bands, band in use and network mode') ],
		[ 'DATOS', 'DATA', _('Renew the wwan connection') ],
		[ 'RADIO', 'RADIO', _('Restart the modem radio') ],
		[ 'MODEM', 'MODEM', _('Full modem restart') ],
		[ 'TUNEL', 'TUNNEL', _('Restart the WireGuard tunnel') ],
		[ 'REINICIAR', 'REBOOT', _('Reboot the router') ],
		[ 'MODO 4G/AUTO/3G', 'MODE 4G/AUTO/3G', _('Change the network mode (automatic rollback)') ],
		[ 'BANDAS TODAS', 'BANDS ALL', _('Allow every LTE band of the modem (automatic rollback)') ],
		[ 'VIGILANTE SI/NO', 'WATCHDOG ON/OFF', _('Turn the watchdog on or off') ],
		[ 'WIFI SI/NO', 'WIFI ON/OFF', _('Turn the router WiFi on or off') ],
		[ 'AYUDA', 'HELP', _('List of commands') ]
	];
	return E('table', { 'class': 'mm-sms', 'style': 'margin-top:.5em' }, [
		E('tr', {}, [ E('th', {}, _('Spanish')), E('th', {}, _('English')), E('th', {}, _('What it does')) ])
	].concat(rows.map(function(r) {
		return E('tr', {}, [ E('td', { 'class': 'n' }, r[0]), E('td', { 'class': 'n' }, r[1]), E('td', { 'class': 't' }, r[2]) ]);
	})));
}

Sms.prototype.buttons = function() {
	return [ this.bRead, this.bDelSel, this.bDelAll, this.bSend, this.bUssd, this.bKey, this.bKeyDel ];
};

Sms.prototype.send = function(req) {
	return sendRequest(req, this.res, this.buttons());
};

Sms.prototype.updateCount = function() {
	var p = smsPrepare(this.text.value);
	var txt = _('%d of 160 characters').format(p.len);
	if (p.bad.length)
		txt += ' · ' + _('These characters cannot be sent: %s').format(p.bad.join(' '));
	this.count.textContent = txt;
	this.count.className = 'mm-note' + ((p.len > 160 || p.bad.length) ? ' mm-warn' : '');
};

Sms.prototype.update = function(raw, resRaw, busy) {
	var self = this, d = null, res = null;
	try { d = raw ? JSON.parse(raw) : null; } catch (e) { }
	try { res = resRaw ? JSON.parse(resRaw) : null; } catch (e) { }
	busy = busy || !!(res && res.state === 'running');

	if (res && SMS_ACTS[res.action])
		showResult(this.res, res);
	this.buttons().forEach(function(b) { b.disabled = busy; });

	/* The list is only rebuilt when it changes, so ticked boxes are kept */
	if (raw === this.lastRaw)
		return;
	this.lastRaw = raw;

	if (!d) {
		dom.content(this.list, E('div', { 'class': 'mm-note' }, _('No SMS data yet.')));
		return;
	}

	this.updateCmd(d.cmd || {});

	var groups = smsGroups(d.recv && d.recv.msg);
	this.title.textContent = groups.length ? _('Received messages (%d)').format(groups.length) : _('Received messages');

	var mem = [];
	if (d.used != null && d.total != null)
		mem.push(_('SIM memory: %d of %d').format(d.used, d.total));
	mem.push(d.ts ? _('read at %s').format(new Date(d.ts * 1000).toLocaleTimeString()) : '');
	if (!d.ok && d.ts)
		mem.push(_('the last read failed'));
	dom.content(this.mem, [
		mem.filter(Boolean).join(' · '),
		(d.used != null && d.total && d.used >= d.total)
			? E('div', { 'class': 'mm-warn' }, _('The memory is full: new messages cannot be received until you delete some.')) : ''
	]);

	var old = this.checks;
	this.checks = {};
	dom.content(this.list, groups.length ? E('table', { 'class': 'mm-sms' }, [
		E('tr', {}, [ E('th', {}), E('th', {}, _('Date')), E('th', {}, _('From')), E('th', {}, _('Message')) ])
	].concat(groups.map(function(g) {
		var key = g.idx.join(' ');
		var c = E('input', { 'type': 'checkbox', 'checked': (old[key] && old[key].checked) ? '' : null });
		self.checks[key] = c;
		return E('tr', {}, [
			E('td', { 'class': 'c' }, c),
			E('td', { 'class': 'd' }, g.ts || '—'),
			E('td', { 'class': 'n' }, g.sender || '—'),
			E('td', { 'class': 't' }, [ g.text, g.missing ? E('div', { 'class': 'mm-warn' }, _('Part of this message has not arrived yet')) : '' ])
		]);
	}))) : E('div', { 'class': 'mm-note' }, _('No messages on the SIM.')));

	var sent = (d.sent || []).slice().reverse();
	dom.content(this.sentBox, sent.length ? [
		E('h3', { 'style': 'margin:1.2em 0 .5em' }, _('Sent since the last boot')),
		E('table', { 'class': 'mm-sms' }, sent.map(function(m) {
			return E('tr', {}, [
				E('td', { 'class': 'd' }, new Date(m.ts * 1000).toLocaleString()),
				E('td', { 'class': 'n' }, m.number),
				E('td', { 'class': 't' }, m.text)
			]);
		}))
	] : '');
};

Sms.prototype.updateCmd = function(c) {
	var st;
	if (!c.enabled)
		st = E('span', {}, _('Off (turn them on below and press “Save & Apply”)'));
	else if (!c.key)
		st = E('span', { 'class': 'mm-warn' }, _('On, but there is no key: save one'));
	else if (!c.numbers)
		st = E('span', { 'class': 'mm-warn' }, _('On, but there are no authorized numbers: add them below'));
	else
		st = E('span', { 'style': 'color:#3fb950' }, _('Active'));
	dom.content(this.cmdInfo, E('table', {}, [
		row(_('State'), st),
		row(_('Key saved'), c.key ? _('Yes') : _('No')),
		row(_('Authorized numbers'), String(c.numbers || 0)),
		c.locked ? E('tr', {}, [ E('td', { 'class': 'k' }, _('Locked')),
			E('td', { 'class': 'mm-warn' }, _('After 3 wrong keys: %d min left').format(Math.ceil(c.locked / 60))) ]) : ''
	]));
	if (c.key !== this.keySaved) {
		this.keySaved = c.key;
		this.loadKey();
	}
};

/* The saved key is shown hidden, with a Show button */
Sms.prototype.loadKey = function() {
	var self = this;
	return L.resolveDefault(fs.read(SETTINGS), '').then(function(txt) {
		var c = parseSettings(txt);
		if (!self.keyTouched)
			self.key.value = (c.cmd && c.cmd.key) || '';
	});
};

Sms.prototype.keyOp = function(remove) {
	var self = this, k = this.key.value.trim();
	if (!remove && !/^[A-Za-z0-9]{4,32}$/.test(k))
		return ui.addNotification(null, E('p', {}, _('The key must have 4 to 32 letters or digits, without spaces.')), 'warning');
	confirmBox(remove ? _('Remove key') : _('Save key'), [
		remove ? _('The key will be removed and SMS commands will stop working until a new one is saved.')
			: _('This key will be needed at the start of every SMS command. Upper and lower case are the same.')
	], remove ? _('Remove key') : _('Save key'), function() {
		self.keyTouched = false;
		if (remove) self.key.value = '';
		self.send({ action: 'sms_key', key: remove ? '' : k });
	});
};

Sms.prototype.delOp = function(all) {
	var self = this;
	var keys = Object.keys(this.checks).filter(function(k) { return all || self.checks[k].checked; });
	if (!keys.length)
		return ui.addNotification(null, E('p', {}, all ? _('There are no messages to delete.') : _('Tick the messages to delete.')), 'warning');
	var ids = keys.join(' ').split(' ');
	confirmBox(_('Delete messages'), [
		_('Messages that will be deleted from the SIM: %d. This cannot be undone.').format(keys.length)
	], _('Delete'), function() {
		self.send({ action: 'sms_delete', ids: ids.join(' ') });
	});
};

Sms.prototype.sendOp = function() {
	var self = this, num = this.number.value.replace(/[\s+]/g, ''), p = smsPrepare(this.text.value);
	if (!/^[0-9]{3,20}$/.test(num))
		return ui.addNotification(null, E('p', {}, _('Type the number with digits only, in international format without +, for example 34600123456.')), 'warning');
	if (!p.text.trim())
		return ui.addNotification(null, E('p', {}, _('Write the message.')), 'warning');
	if (p.bad.length)
		return ui.addNotification(null, E('p', {}, _('These characters cannot be sent: %s').format(p.bad.join(' '))), 'warning');
	if (p.len > 160)
		return ui.addNotification(null, E('p', {}, _('The message is longer than 160 characters.')), 'warning');
	confirmBox(_('Send SMS'), [
		_('An SMS will be sent to %s. Your operator may charge for it.').format(num),
		E('div', { 'class': 'mm-sms' }, E('div', { 'class': 't', 'style': 'white-space:pre-wrap' }, p.text))
	], _('Send'), function() {
		self.send({ action: 'sms_send', number: num, text: p.text }).then(function(ok) {
			if (ok) { self.text.value = ''; self.updateCount(); }
		});
	});
};

Sms.prototype.ussdOp = function() {
	var self = this, code = this.code.value.replace(/\s/g, '');
	if (!/^[0-9*#]{2,30}$/.test(code))
		return ui.addNotification(null, E('p', {}, _('Type a USSD code with digits, * and # only, for example *111#.')), 'warning');
	confirmBox(_('USSD code'), [
		_('The code %s will be sent to the operator.').format(code)
	], _('Send code'), function() {
		self.send({ action: 'ussd', code: code });
	});
};

/* Connection watchdog card */
function wdCard(wd, eventsTxt) {
	if (!wd)
		return card(_('Connection watchdog'), [ E('div', { 'class': 'mm-note' }, _('No watchdog data.')) ]);

	var state = wd.state || '—';
	var color = !wd.enabled ? '#8b949e'
		: (state === 'OK') ? '#3fb950'
		: (/^(Recovering|No recovery)/.test(state)) ? '#db6d28'
		: (/^(No coverage|SIM locked)/.test(state)) ? '#f85149'
		: '#d29922';

	var lines = (eventsTxt || '').split('\n').filter(Boolean).reverse().slice(0, 12);
	/* Counters taken from the persistent log (they survive reboots). Only the
	   action lines count, not the "Connection recovered after: ..." ones.
	   Lines written by versions before 1.3.0 (in Spanish) are counted too. */
	var all = (eventsTxt || '').split('\n').filter(Boolean);
	var count = function(re) { return all.filter(function(l) { return re.test(l); }).length; };
	var nRenew  = count(/ (No traffic on wwan .*: renew wwan|Sin tráfico por wwan .*: renovar wwan)/);
	var nRadio  = count(/ (Still no traffic: restart the modem radio|Sigue sin tráfico: reiniciar la radio del módem)/);
	var nModem  = count(/ (Still no traffic: full modem restart|The modem does not answer AT: USB reset|Sigue sin tráfico: reinicio completo del módem|El módem no responde a AT: reinicio por USB)/);
	var reboots = all.filter(function(l) { return / (No recovery after restarting the modem: reboot the router|Sin recuperación tras reiniciar el módem: reiniciar el router)/.test(l); });
	var lastReboot = reboots.length ? reboots[reboots.length - 1].substr(0, 19) : null;
	var since = all.length ? all[0].substr(0, 10) : null;

	var list = E('ul', { 'class': 'mm-events' }, lines.length ? lines.map(function(l) {
		var m = l.match(/^(\S+ \S+) (.*?)( \[.*\])?$/);
		var t = m ? m[1] : '', msg = m ? m[2] : l, radio = (m && m[3]) ? m[3].trim() : '';
		var cls = /(recovered|recuperada)/i.test(msg) ? 'ok' : /(reboot the router|reiniciar el router)/.test(msg) ? 'reboot' : 'bad';
		radio = radio.replace(/^\[band /, '[' + _('band') + ' ');
		return E('li', { 'class': cls }, [
			E('span', { 'class': 't' }, t), tr(msg),
			radio ? E('div', { 'class': 'r' }, radio) : ''
		]);
	}) : [ E('li', {}, _('No events recorded.')) ]);

	return card(_('Connection watchdog'), [
		E('div', { 'class': 'mm-note', 'style': 'font-size:1em;margin:0 0 .5em' }, [
			E('span', { 'class': 'mm-ok-dot', 'style': 'background:' + color }),
			wd.enabled ? tr(state) : _('Disabled')
		]),
		E('table', {}, [
			row(_('Consecutive failures'), wd.enabled ? wd.fails + ' / ' + wd.fails_max : null),
			row(_('Test targets'), wd.targets),
			row(since ? _('Recorded actions (since %s)').format(since) : _('Recorded actions'),
				_('renew wwan %d · radio %d · modem %d · router %d').format(nRenew, nRadio, nModem, reboots.length)),
			row(_('Reboot the router'), wd.reboot ? _('Allowed (last step)') : _('Not allowed')),
			row(_('Last router reboot'), lastReboot)
		]),
		E('div', { 'class': 'mm-note', 'style': 'margin-top:.6em' }, _('Latest events (with the radio situation at that moment):')),
		list
	]);
}

return view.extend({
	load: function() {
		return readAll();
	},

	build: function(raw, histTxt, eventsTxt) {
		var st = null;
		try { st = JSON.parse(raw); } catch (e) { }

		if (!st)
			return E('div', { 'class': 'alert-message warning' },
				_('No data: the modem-monitor service is not running or has not made its first read yet.'));

		var hist = parseHistory(histTxt);
		var age = Math.round(Date.now() / 1000 - st.ts);
		var stale = age > Math.max(3 * (st.interval || 10), 60);
		var registered = (st.reg === 1 || st.reg === 5);
		var nodes = [];

		if (stale)
			nodes.push(E('div', { 'class': 'alert-message warning' },
				_('The data is %d s old: the service is not updating.').format(age)));
		else if (!st.ok)
			nodes.push(E('div', { 'class': 'alert-message warning' },
				_('The modem does not answer on %s.').format(st.port)));

		var dotColor = registered ? '#3fb950' : (st.ok ? '#d29922' : '#f85149');

		/* Row 1: coverage and signal · network and cell · watchdog */
		nodes.push(E('div', { 'class': 'mm-grid c3' }, [
			card(_('Coverage and signal'), [
				E('div', { 'class': 'mm-hero' }, [
					bars(st.bars, !registered),
					E('div', {}, [
						E('div', { 'class': 'big' }, (st.rsrp != null) ? st.rsrp + ' dBm' : '—'),
						E('div', { 'class': 'sub' }, [st.operator, st.act, st.band_txt].filter(Boolean).join(' · ') || '—')
					])
				]),
				E('div', { 'class': 'mm-note' }, [
					E('span', { 'class': 'mm-ok-dot', 'style': 'background:' + dotColor }),
					tr(st.reg_txt) + (st.leds ? '' : ' · ' + _('coverage LEDs disabled'))
				]),
				E('div', { 'class': 'mm-sep' }),
				meter('rsrp', st.rsrp),
				meter('rsrq', st.rsrq),
				meter('sinr', st.sinr, _('estimated')),
				meter('rssi', st.rssi)
			]),
			card(_('Network and cell'), [
				E('table', {}, [
					row(_('Operator'), st.operator ? st.operator + ' (' + st.plmn + ')' : null),
					row(_('Technology'), [st.act, st.band_txt].filter(Boolean).join(' · ') || null),
					row(_('Registration'), tr(st.reg_txt)),
					row(_('SIM'), simTxt(st.sim)),
					row(_('APN'), st.apn),
					row(_('wwan IP'), st.wan_ip),
					row(_('Connected'), fmtUptime(st.wan_uptime))
				]),
				E('div', { 'class': 'mm-sep' }),
				E('table', {}, [
					row('TAC', st.tac ? st.tac + ' (' + parseInt(st.tac, 16) + ')' : null),
					row('Cell ID', st.ci),
					row(_('eNB / sector'), (st.enb != null) ? st.enb + ' / ' + st.cell : null)
				])
			]),
			wdCard(st.wd, eventsTxt)
		]));

		/* Row 2: charts */
		nodes.push(E('div', { 'class': 'mm-grid c2' }, [
			chart(hist, 'rsrp', '#58a6ff'),
			chart(hist, 'sinr', '#3fb950', _('estimated'))
		]));

		/* Footer: modem data */
		nodes.push(E('div', { 'class': 'mm-foot' },
			[ st.model, st.fw, st.port, _('last read %s').format(new Date(st.ts * 1000).toLocaleTimeString()) ].filter(Boolean).join(' · ')));

		return E('div', {}, nodes);
	},

	render: function(data) {
		var self = this;
		var box = E('div', { 'id': 'mm-status' }, this.build(data[0], data[1], data[2]));
		var st0 = null;
		try { st0 = JSON.parse(data[0]); } catch (e) { }
		var mgmt = new Mgmt(st0 || {});
		mgmt.update(st0, data[3]);
		var sms = new Sms();
		sms.update(data[4], data[3], !!(st0 && st0.mgmt && st0.mgmt.busy));

		poll.add(function() {
			return readAll().then(function(r) {
				dom.content(box, self.build(r[0], r[1], r[2]));
				var st = null;
				try { st = JSON.parse(r[0]); } catch (e) { }
				mgmt.update(st, r[3]);
				sms.update(r[4], r[3], !!(st && st.mgmt && st.mgmt.busy));
			});
		}, 5);

		var m, s, o;
		m = new form.Map('modem-monitor');

		s = m.section(form.NamedSection, 'main', 'monitor', _('Service configuration'));
		s.tab('general', _('Reading and LEDs'));
		s.tab('wd', _('Connection watchdog'));
		s.tab('mgmt', _('Modem management'));
		s.tab('sms', _('SMS'));

		/* --- Reading and LEDs --- */
		o = s.taboption('general', form.Flag, 'enabled', _('Service enabled'));
		o.default = '1';
		o.rmempty = false;

		o = s.taboption('general', form.ListValue, 'device', _('AT port'),
			_('ttyUSB2 recommended; it leaves ttyUSB1 free for sending AT commands by hand.'));
		o.value('/dev/ttyUSB2', '/dev/ttyUSB2');
		o.value('/dev/ttyUSB1', '/dev/ttyUSB1');
		o.default = '/dev/ttyUSB2';

		o = s.taboption('general', form.Value, 'interval', _('Read interval (s)'),
			_('How often the signal and the modem data are read (charts and LEDs).'));
		o.datatype = 'range(5,300)';
		o.default = '10';

		o = s.taboption('general', form.Value, 'history', _('History samples'),
			_('Kept in RAM. With a 10 s interval, 720 samples = 2 hours.'));
		o.datatype = 'range(60,4320)';
		o.default = '720';

		o = s.taboption('general', form.Flag, 'leds', _('Coverage LEDs'),
			_('Lights 1 to 3 bars according to the measured RSRP (with 2 dB of hysteresis). Without network registration the first one blinks.'));
		o.default = '1';
		o.rmempty = false;

		o = s.taboption('general', form.Value, 'led_rsrp_3', _('3 bars from (dBm)'));
		o.datatype = 'range(-140,-44)';
		o.default = '-90';
		o.depends('leds', '1');

		o = s.taboption('general', form.Value, 'led_rsrp_2', _('2 bars from (dBm)'));
		o.datatype = 'range(-140,-44)';
		o.default = '-105';
		o.depends('leds', '1');

		o = s.taboption('general', form.Value, 'led_rsrp_1', _('1 bar from (dBm)'),
			_('Below this value no bar is lit.'));
		o.datatype = 'range(-140,-44)';
		o.default = '-115';
		o.depends('leds', '1');

		/* --- Connection watchdog --- */
		o = s.taboption('wd', form.Flag, 'wd_enabled', _('Watchdog enabled'),
			_('Checks that traffic comes in through wwan (usb0). If almost nothing comes in, it pings the test targets over the 4G link.'));
		o.default = '1';
		o.rmempty = false;

		o = s.taboption('wd', form.DynamicList, 'wd_targets', _('Test targets'),
			_('The ping always goes out over the 4G link (usb0), never through the WireGuard tunnel. One answer is enough.'));
		o.datatype = 'ip4addr';
		o.default = [ '1.1.1.1', '8.8.8.8' ];
		o.depends('wd_enabled', '1');

		o = s.taboption('wd', form.Value, 'wd_interval', _('Check interval (s)'),
			_('How often the watchdog checks for traffic on wwan. Independent of the modem read interval.'));
		o.datatype = 'range(2,60)';
		o.default = '5';
		o.depends('wd_enabled', '1');

		o = s.taboption('wd', form.Value, 'wd_fails', _('Consecutive failures before acting'),
			_('Checks in a row without traffic before the first step. With a 5 s interval and 3 failures it acts after 15 s.'));
		o.datatype = 'range(2,30)';
		o.default = '3';
		o.depends('wd_enabled', '1');

		o = s.taboption('wd', form.Flag, 'wd_reboot', _('Allow rebooting the router (last step)'),
			_('Steps: 1) renew wwan, 2) restart the modem radio, 3) restart the modem, 4) reboot the router. After each step it waits to see whether the link recovers. Without coverage (modem not registered on the network) the router is not rebooted: it waits for coverage to come back.'));
		o.default = '1';
		o.rmempty = false;
		o.depends('wd_enabled', '1');

		o = s.taboption('wd', form.Button, '_clear_events', _('Event log'),
			_('Clears /etc/modem-monitor/events.log: the event list and the action counters go back to zero. No need to save or apply.'));
		o.inputtitle = _('Clear log');
		o.inputstyle = 'remove';
		o.onclick = function() {
			return new Promise(function(resolve) {
				ui.showModal(_('Clear event log'), [
					E('p', {}, _('Delete all the events recorded by the watchdog? The action counters will go back to zero.')),
					E('div', { 'class': 'right' }, [
						E('button', { 'class': 'btn', 'click': function() { ui.hideModal(); resolve(); } }, _('Cancel')),
						' ',
						E('button', { 'class': 'btn cbi-button-negative', 'click': function() {
							fs.write(EVENTS, '').then(function() {
								ui.hideModal();
								ui.addNotification(null, E('p', {}, _('Event log cleared.')), 'info');
								return readAll().then(function(r) { dom.content(box, self.build(r[0], r[1], r[2])); });
							}).catch(function(e) {
								ui.hideModal();
								ui.addNotification(null, E('p', {}, _('Could not clear the log: %s').format(e)), 'danger');
							}).finally(resolve);
						} }, _('Clear'))
					])
				]);
			});
		};

		/* --- Modem management (not stored in UCI: applied by the service) --- */
		o = s.taboption('mgmt', form.DummyValue, '_mgmt');
		o.render = function() { return mgmt.node; };

		o = s.taboption('mgmt', form.Value, 'mgmt_wait', _('Rollback time (s)'),
			_('Maximum time waiting for real traffic on wwan after changing the APN, the network mode or the bands. If it does not arrive, the previous settings are restored. Saved with “Save & Apply”.'));
		o.datatype = 'range(30,600)';
		o.default = '30';
		o.placeholder = '30';

		/* --- SMS (sent and deleted by the service) --- */
		o = s.taboption('sms', form.DummyValue, '_sms');
		o.render = function() { return sms.node; };

		o = s.taboption('sms', form.Flag, 'sms_cmd', _('SMS commands enabled'),
			_('Carry out commands received by SMS from the authorized numbers (see “SMS commands” above).'));
		o.default = '0';
		o.rmempty = false;

		o = s.taboption('sms', form.DynamicList, 'sms_numbers', _('Authorized numbers'),
			_('Only SMS from these numbers can run commands. International format, for example 34600123456 (a + and spaces are ignored).'));
		o.validate = function(id, v) {
			return (!v || /^\+?[0-9 ]{3,24}$/.test(v)) ? true : _('Digits only, optionally with + and spaces');
		};

		o = s.taboption('sms', form.Value, 'sms_interval', _('SMS read interval (s)'),
			_('How often the messages stored on the SIM are read. 0 = only when you press “Read now”. Saved with “Save & Apply”.'));
		o.datatype = 'range(0,3600)';
		o.default = '60';
		o.placeholder = '60';

		return m.render().then(function(formNode) {
			return E('div', {}, [
				E('style', {}, CSS),
				E('h2', {}, _('4G Modem')),
				E('div', { 'class': 'cbi-map-descr' }, _('Modem status read over AT commands, 4G connection watchdog, modem management (APN, PIN, network mode and bands) and SMS.')),
				box,
				formNode
			]);
		});
	}
});
