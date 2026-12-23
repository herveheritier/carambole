/* Pont entre le jeu (scripts classiques) et les modules dualSenseGyro (js/dualsense/). */
import {
  DualSenseController,
  getGrantedDualSenseDevices,
  isWebHidSupported,
  requestDualSenseDevice
} from './dualsense/index.js';

const controller = new DualSenseController();
const listeners = new Set();

function emit() {
  listeners.forEach(function (fn) {
    try { fn(bridge); } catch (err) { /* un écouteur cassé ne bloque pas les autres */ }
  });
}

const bridge = {
  supported: isWebHidSupported(),

  get connected() {
    return controller.connected;
  },

  get state() {
    return controller.state;
  },

  get name() {
    return controller.name;
  },

  get transport() {
    return controller.transport;
  },

  onStatus(fn) {
    listeners.add(fn);
    return function () { listeners.delete(fn); };
  },

  // Ouvre le sélecteur WebHID : à appeler depuis un clic.
  async connect() {
    const device = await requestDualSenseDevice();
    if (!device) return false;
    await controller.open(device);
    return true;
  },

  // Reconnecte une manette déjà autorisée pour cette origine, sans boîte de dialogue.
  async autoConnect() {
    if (!bridge.supported || controller.connected) return controller.connected;
    let devices = [];
    try {
      devices = await getGrantedDualSenseDevices();
    } catch (err) {
      devices = [];
    }
    if (!devices.length) return false;
    try {
      await controller.open(devices[0]);
    } catch (err) {
      return false;
    }
    return true;
  },

  async disconnect() {
    if (!controller.connected) return;
    await controller.close();
  },

  recenter(samples) {
    if (controller.connected) controller.recenter(samples === undefined ? 60 : samples);
  }
};

controller.addEventListener('connect', emit);
controller.addEventListener('disconnect', emit);

globalThis.CaramboleDualSense = bridge;
globalThis.dispatchEvent(new Event('caramboleds-ready'));
