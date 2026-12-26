// Web-only stand-in for expo-task-manager (see metro.config.js). Never bundled into the phone app.
module.exports = {
  __esModule: true,
  defineTask: () => {},
  isTaskDefined: () => false,
  isTaskRegisteredAsync: async () => false,
  unregisterTaskAsync: async () => {},
  unregisterAllTasksAsync: async () => {},
};
