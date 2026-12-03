// .js (não .ts): jest exige ts-node para ler jest.config.ts e ele não está instalado.
/** @type {import("jest").Config} */
module.exports = {
  testEnvironment: "node",
  roots: ["<rootDir>/tests"],
  testMatch: ["**/*.test.ts"],
  moduleFileExtensions: ["ts", "js", "json", "node"],
  transform: {
    "^.+\\.ts$": ["ts-jest", { tsconfig: "tests/tsconfig.json" }],
  },
  globalSetup: "<rootDir>/tests/setup/global-setup.ts",
  setupFiles: ["<rootDir>/tests/setup/env.ts"],
  setupFilesAfterEnv: ["<rootDir>/tests/setup/after-env.ts"],
  clearMocks: true,
  maxWorkers: 1,
  testTimeout: 30000,
};
