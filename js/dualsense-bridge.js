/* Pont entre le jeu (scripts classiques) et les modules dualSenseGyro (js/dualsense/). */
import {
  DualSenseController,
  getConnectionMethod,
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

  // Système détecté (linux, windows, macos, other) et méthode de connexion choisie.
  get platform() {
    return controller.platform;
  },

  get method() {
    return controller.method;
  },

  get methodLabel() {
    return controller.methodLabel;
  },

  get platformSetup() {
    return getConnectionMethod(controller.platform).setup;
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
  },

  // Calibrage utilisateur : moyenne les capteurs sur `samples` rapports (manette immobile).
  calibrate(samples) {
    if (controller.connected) controller.recenter(samples === undefined ? 500 : samples);
  },

  get calibrating() {
    return controller.connected && controller.processor.isCalibrating;
  },

  get calibrationProgress() {
    return controller.processor ? controller.processor.calibrationProgress : null;
  },

  get gyroBias() {
    const bias = controller.processor ? controller.processor.gyroBias : null;
    return bias ? { x: bias.x, y: bias.y, z: bias.z } : null;
  },

  // Vecteur accéléromètre moyen (en g) mesuré pendant le calibrage.
  get accelBias() {
    const bias = controller.processor ? controller.processor.accelBias : null;
    return bias ? { x: bias.x, y: bias.y, z: bias.z } : null;
  },

  // Remet l'orientation à zéro et applique un vecteur de référence enregistré.
  useUserBias(bias) {
    if (!controller.connected || !bias) return false;
    const x = Number(bias.x);
    const y = Number(bias.y);
    const z = Number(bias.z);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false;
    controller.recenter(0);
    controller.processor.setGyroBias({ x, y, z });
    controller.processor.setAccelBias({ x, y, z });
    return true;
  }
};

controller.addEventListener('connect', emit);
controller.addEventListener('disconnect', emit);

globalThis.CaramboleDualSense = bridge;
globalThis.dispatchEvent(new Event('caramboleds-ready'));
