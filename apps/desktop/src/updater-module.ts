import { autoUpdater, type AppUpdater } from "electron-updater";

export function getElectronAutoUpdater(): AppUpdater {
  return autoUpdater;
}
