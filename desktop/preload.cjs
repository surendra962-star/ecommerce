const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("friendsBakeryDesktop", {
  present: true,
});
