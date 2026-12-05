import { AppRegistry } from 'react-native';
import Config from 'react-native-config';

global.__DEMO_BUILD__ = Config.DEMO_BUILD === 'true';
const App = require('./src/application/App').default;
AppRegistry.registerComponent('EnergyHub', () => App);