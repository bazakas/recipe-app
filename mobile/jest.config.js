/** @type {import("jest").Config} */
module.exports = {
  preset: "jest-expo",
  // The app shares code with the website, which is outside this folder.
  roots: ["<rootDir>/tests"],
  setupFiles: ["<rootDir>/tests/setup.ts"],
  moduleNameMapper: {
    "^@/lib/(.*)$": "<rootDir>/../src/lib/$1",
    "^~/(.*)$": "<rootDir>/src/$1",
  },
};
