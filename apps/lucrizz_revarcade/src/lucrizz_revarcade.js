// SPDX-License-Identifier: MIT
/**
 * lucrizz_revarcade: Rev Arcade on iDrive 8. Draws the game Rev Bird in the
 * middle of the cluster through cluster-render (the widget target, or the
 * target "revarcade" when the optional tool revarcade-widget is installed),
 * and shows a page on the central display: status, highscore, the switch
 * "Spiel aktiv", and how to pick the widget in the cluster.
 *
 * Safety: the game runs only at a standstill (core/game.js: any speed but
 * exactly 0, also none, pauses it). The car's signals are not wired yet
 * (car.js is a stub; AM-AUTO.md), so on the car the game shows PAUSIERT
 * until they are.
 *
 * Nothing here stops, starts or restarts cluster-render.
 *
 * Node 8. Its modules are flat (./name.js), the copies tools/build.js makes
 * of the repository's core/, backends/cluster/ and signals/car.js.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const OnlineApp = require('oap-sdk/src/core/OnlineApp.js');
const logging = require('oap-sdk/src/logging/logging');
const gameLib = require('./game.js');
const backendLib = require('./cluster_backend.js');
const carLib = require('./car.js');

const logger = logging.getSDKLogger();

/* The app's data folder, as the Store finds its own (mgu-store
 * apps/robertn_store/src/store.js DATA_DIR): next to the package. */
const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const SETTINGS_FILE = path.join(DATA_DIR, 'revarcade.json');
const TICK_MS = 33;
const SAVE_DELAY_MS = 2000;
const PRESS_TWICE_MS = 400;   // a press can arrive as action and as userEvent

const N = {
    state: 'ST_OnlineApps_RevArcade',
    status: 'revStatus',
    signals: 'revSignals',
    highscore: 'revHighscore',
    active: 'revActive',
    help: ['revHelp1', 'revHelp2', 'revHelp3', 'revHelp4']
};

function readSettings() {
    try {
        const s = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
        return {
            highscore: Math.max(0, Math.floor(Number(s.highscore) || 0)),
            active: s.active !== false
        };
    } catch (e) {
        return { highscore: 0, active: true };
    }
}

function writeSettings(s) {
    try {
        if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
        const tmp = SETTINGS_FILE + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify({ highscore: s.highscore, active: s.active }));
        fs.renameSync(tmp, SETTINGS_FILE);
    } catch (e) {
        logger.warn(`settings not saved: ${e.message}`);
    }
}

/* start reasons that bring the app to the front (as in the Store) */
const FOREGROUND_REASONS = ['ENTRY_POINT', 'LUM', 'BOOKMARK', 'START_WIDGET', 'TRIGGER_HMI', 'SPEECH_COMMAND'];
const ENTRY_TWICE_MS = 3000;

class RevArcade extends OnlineApp {
    constructor() {
        super();
        this._settings = readSettings();
        this._game = gameLib.createGame({ seed: (Date.now() % 2147483647) || 1, highscore: this._settings.highscore });
        this._car = carLib.createCarSource();
        this._backend = backendLib.createClusterBackend({
            app: 'lucrizz_revarcade',
            log: (line) => logger.info(`cluster: ${line}`)
        });
        this._backend.setActive(this._settings.active);
        this._timer = null;
        this._last = 0;
        this._rendered = 0;
        this._saveTimer = null;
        this._comp = {};
        this._written = {};
        this._lastPress = 0;
        this._shutdownPromise = null;
        this._entryOpen = null;
        this._entryMapped = false;   // the tile's entry state mapped
        this._entryPending = null;   // a tap that came before that

        this.on('initialized', () => {
            this._appInitialized().catch((err) => logger.error(`init failed: ${err && err.message}`));
        });
        this.on('shutdown', (reason) => this._handleShutdown(reason));
        this.on('error', (err) => logger.warn(`OnlineApp error: ${err && err.message}`));
        this.on('entryPointExecute', (uuid) => this._onEntryPointExecute(uuid));
    }

    _appInitialized() {
        logger.info(`revarcade ${this.getAppId()} starting`);
        this._backend.start();
        this._setRunning(this._settings.active);
        if (!this.rhmiApplication) {
            return this.initialized();
        }
        /* A tap on the tile of an app that is not running starts it: the
         * tap's entryPointExecute then comes before the tile is mapped and
         * is lost. Like the Store, a foreground start registers active and
         * opens the last executed entry point once it is mapped. */
        const foreground = this._startedForeground();
        return this._setupRhmi()
            .then(() => this._registerEntryPoints())
            .then(() => {
                if (foreground && this.registerActive) this.registerActive();
                return this.initialized();
            })
            .then(() => {
                this._render();
                const last = this._entryPending ||
                    (this.getLastExecutedEntryPointUuid && this.getLastExecutedEntryPointUuid());
                this._entryPending = null;
                if (last) return this._onEntryPointExecute(last);
                if (foreground) return this._openPage();
                return undefined;
            });
    }

    _startedForeground() {
        const data = this.getVisibilityData && this.getVisibilityData();
        const reason = (data && data.reason) || this.startReason;
        return FOREGROUND_REASONS.indexOf(reason) >= 0;
    }

    /* --- the game loop: only while the game is on ----------------------- */

    _setRunning(on) {
        if (on && !this._timer) {
            this._last = Date.now();
            this._timer = setInterval(() => this._tick(), TICK_MS);
        } else if (!on && this._timer) {
            clearInterval(this._timer);
            this._timer = null;
        }
    }

    _tick() {
        const now = Date.now();
        const dt = now - this._last;
        this._last = now;
        this._game.step(dt, this._car.read(now), { hold: this._backend.held() });
        this._backend.draw(this._game.draw());
        const after = this._game.status();
        if (after.highscore !== this._settings.highscore) {
            this._settings.highscore = after.highscore;
            this._saveSoon();
        }
        /* the page follows twice a second; only changed cells are written */
        if (now - this._rendered >= 500) {
            this._rendered = now;
            this._render();
        }
    }

    _saveSoon() {
        if (this._saveTimer) return;
        this._saveTimer = setTimeout(() => {
            this._saveTimer = null;
            writeSettings(this._settings);
        }, SAVE_DELAY_MS);
    }

    _toggleActive() {
        const now = Date.now();
        if (now - this._lastPress < PRESS_TWICE_MS) return;
        this._lastPress = now;
        this._settings.active = !this._settings.active;
        this._backend.setActive(this._settings.active);
        this._setRunning(this._settings.active);
        writeSettings(this._settings);
        this._render();
    }

    /* --- the page ----------------------------------------------------------- */

    _setupRhmi() {
        const rhmi = this.rhmiApplication;
        const names = [N.state, N.status, N.signals, N.highscore, N.active].concat(N.help);
        for (const name of names) {
            this._comp[name] = rhmi.getByName(name);
            if (!this._comp[name]) {
                return Promise.reject(new Error(`uiDescription has no ${name}`));
            }
        }
        const button = this._comp[N.active];
        let buttonId = null;
        try {
            buttonId = Number(button.getId());
        } catch (e) {
            buttonId = null;
        }
        button.on('action', () => this._toggleActive());
        rhmi.on('userEvent', (ev) => {
            if (ev && ev.eventType === 'ACTION' && buttonId !== null && Number(ev.sourceId) === buttonId) {
                this._toggleActive();
            }
        });
        rhmi.on('restoreHmi', () => {
            this._written = {};
            this._render();
        });
        return Promise.resolve();
    }

    _registerEntryPoints() {
        const descriptions = (this.appDescription && this.appDescription.application.entryPoints) || [];
        const ours = this.getEntryPoints().find(
            (ep) => descriptions.some((d) => d.uuid === ep.getDescription().uuid));
        if (!ours) {
            return Promise.reject(new Error('no entry point handed over by the manager'));
        }
        const uuid = ours.getDescription().uuid;
        return ours.init()
            .then(() => this.rhmiApplication.mapEntryState(uuid, this._comp[N.state]))
            .then(() => { this._entryMapped = true; })
            .then(() => ours.setAvailability('ENABLED'))
            .then(() => logger.info('entry point ENABLED'));
    }

    /* A tap on a running app's tile can come twice (execute and the
     * foreground start's catch-up): the second within ENTRY_TWICE_MS is the
     * same tap. The HMI takes an entry state only for 10 s from the tap;
     * after that it answers INVALID_UUID, and the page is opened directly. */
    _onEntryPointExecute(uuid) {
        if (this._shutdownPromise || !this.rhmiApplication || !uuid) return Promise.resolve();
        if (!this._entryMapped) {
            this._entryPending = uuid;   /* opened once the tile is mapped */
            return Promise.resolve();
        }
        const last = this._entryOpen;
        if (last && last.uuid === uuid && Date.now() - last.at < ENTRY_TWICE_MS) return last.done;
        this._render();
        const done = Promise.resolve(this.rhmiApplication.openEntryState(uuid))
            .catch((err) => {
                const msg = String(err && (err.message || err));
                if (this._shutdownPromise || !/INVALID_UUID/.test(msg)) {
                    logger.warn(`openEntryState failed: ${msg}`);
                    return undefined;
                }
                logger.info('openEntryState refused; opening the page directly');
                return this._openPage();
            });
        this._entryOpen = { uuid, at: Date.now(), done };
        return done;
    }

    _openPage() {
        if (this._shutdownPromise || !this.rhmiApplication) return Promise.resolve();
        return Promise.resolve(this.rhmiApplication.openState(this._comp[N.state]))
            .catch((err) => logger.warn(`openState failed: ${err && (err.message || err)}`));
    }

    _statusText() {
        const st = this._backend.state();
        if (!this._settings.active) return 'Status: aus – das Kombi zeigt seinen eigenen Inhalt';
        if (!st.ready) return 'Status: warte auf cluster-render';
        if (st.layer !== 'shown') return 'Status: bereit – Widget im Kombi noch nicht gewählt (' + (st.target || 'widget') + ')';
        const g = this._game.status();
        const phase = { ready: 'wartet auf Gasstoß', playing: 'läuft', over: 'Game Over', paused: 'PAUSIERT (Fahrzeug rollt)',
            resume: 'wartet auf Gasstoß zum Weiterspielen' }[g.phase] || g.phase;
        return 'Status: im Kombi angezeigt – ' + phase;
    }

    _render() {
        if (!this._comp[N.status]) return;
        this._set(N.status, 'Text', this._statusText());
        this._set(N.signals, 'Text', this._car.valid(Date.now()) ?
            'Fahrzeugsignale: verbunden' :
            'Fahrzeugsignale: noch nicht angebunden – Spiel bleibt pausiert (siehe AM-AUTO.md)');
        this._set(N.highscore, 'Text', 'Rekord: ' + this._settings.highscore);
        this._set(N.active, 'FrequencyText', this._settings.active ? 'An' : 'Aus');
    }

    /* A cell, written only when its value changed. */
    _set(name, cell, value) {
        const key = name + '.' + cell;
        if (this._written[key] === value) return;
        this._written[key] = value;
        Promise.resolve(this._comp[name].setValue(0, cell, value, 'Text'))
            .catch((err) => logger.warn(`write ${key} failed: ${err && err.message}`));
    }

    /* --- the end ---------------------------------------------------------------- */

    _handleShutdown(reason) {
        if (this._shutdownPromise) return this._shutdownPromise;
        logger.info(`revarcade shutting down (${reason})`);
        this._setRunning(false);
        if (this._saveTimer) {
            clearTimeout(this._saveTimer);
            this._saveTimer = null;
        }
        writeSettings(this._settings);
        this._backend.stop();
        this._shutdownPromise = Promise.resolve()
            .then(() => this.destroyBundles().catch((err) => logger.info(`destroyBundles: ${err && err.message}`)))
            .then(() => process.exit(0));
        return this._shutdownPromise;
    }
}

const app = new RevArcade();
app.start().catch((err) => {
    /* stays resident so the manager can stop or restart it */
    logger.error(`revarcade failed to start: ${err && err.message}`);
});
