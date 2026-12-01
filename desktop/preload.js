const { contextBridge } = require("electron");

const arg = process.argv.find((a) => a.startsWith("--clyp-api="));
contextBridge.exposeInMainWorld("clyp", { apiBase: arg ? arg.slice("--clyp-api=".length) : "" });
