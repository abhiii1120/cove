import type {Config} from "jest";

const config:Config = {
    testEnvironment:'node',
    testPathIgnorePatterns:['/node_modules/','/dist/'],
    extensionsToTreatAsEsm:['.ts'],
    moduleNameMapper:{
        '^(\\.{1,2}/.*)\\.js$':'$1',
    },
    transform:{
        '^.+\\.ts$':'@swc/jest'
    }
}

export default config;