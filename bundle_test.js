var __BUNDLE_START_TIME__=globalThis.nativePerformanceNow?nativePerformanceNow():Date.now(),__DEV__=true,process=globalThis.process||{},__METRO_GLOBAL_PREFIX__='',__requireCycleIgnorePatterns=[/(^|\/|\\)node_modules($|\/|\\)/],__unstable_forceFullRefreshPatterns=[];process.env=process.env||{};process.env.NODE_ENV=process.env.NODE_ENV||"development";
(function (global) {
  "use strict";

  global.__r = metroRequire;
  global[`${__METRO_GLOBAL_PREFIX__}__d`] = define;
  global.__c = clear;
  global.__registerSegment = registerSegment;
  var modules = clear();
  var EMPTY = {};
  var CYCLE_DETECTED = {};
  var _ref = {},
    hasOwnProperty = _ref.hasOwnProperty;
  if (__DEV__) {
    global.$RefreshReg$ = global.$RefreshReg$ ?? (() => {});
    global.$RefreshSig$ = global.$RefreshSig$ ?? (() => type => type);
  }
  function clear() {
    modules = new Map();
    return modules;
  }
  if (__DEV__) {
    var verboseNamesToModuleIds = new Map();
    var getModuleIdForVerboseName = verboseName => {
      var moduleId = verboseNamesToModuleIds.get(verboseName);
      if (moduleId == null) {
        throw new Error(`Unknown named module: "${verboseName}"`);
      }
      return moduleId;
    };
    var initializingModuleIds = [];
  }
  function define(factory, moduleId, dependencyMap) {
    if (modules.has(moduleId)) {
      if (__DEV__) {
        var inverseDependencies = arguments[4];
        if (inverseDependencies) {
          global.__accept(moduleId, factory, dependencyMap, inverseDependencies);
        }
      }
      return;
    }
    var mod = {
      dependencyMap,
      factory,
      hasError: false,
      importedAll: EMPTY,
      importedDefault: EMPTY,
      isInitialized: false,
      publicModule: {
        exports: {}
      }
    };
    modules.set(moduleId, mod);
    if (__DEV__) {
      mod.hot = createHotReloadingObject();
      var verboseName = arguments[3];
      if (verboseName) {
        mod.verboseName = verboseName;
        verboseNamesToModuleIds.set(verboseName, moduleId);
      }
    }
  }
  function metroRequire(moduleId, maybeNameForDev) {
    if (moduleId === null) {
      if (__DEV__ && typeof maybeNameForDev === "string") {
        throw new Error("Cannot find module '" + maybeNameForDev + "'");
      }
      throw new Error("Cannot find module");
    }
    if (__DEV__ && typeof moduleId === "string") {
      var verboseName = moduleId;
      moduleId = getModuleIdForVerboseName(verboseName);
      console.warn(`Requiring module "${verboseName}" by name is only supported for ` + "debugging purposes and will BREAK IN PRODUCTION!");
    }
    var moduleIdReallyIsNumber = moduleId;
    if (__DEV__) {
      var initializingIndex = initializingModuleIds.indexOf(moduleIdReallyIsNumber);
      if (initializingIndex !== -1) {
        var cycle = initializingModuleIds.slice(initializingIndex).map(id => modules.get(id)?.verboseName ?? "[unknown]");
        if (shouldPrintRequireCycle(cycle)) {
          cycle.push(cycle[0]);
          console.warn(`Require cycle: ${cycle.join(" -> ")}\n\n` + "Require cycles are allowed, but can result in uninitialized values. " + "Consider refactoring to remove the need for a cycle.");
        }
      }
    }
    var module = modules.get(moduleIdReallyIsNumber);
    return module && module.isInitialized ? module.publicModule.exports : guardedLoadModule(moduleIdReallyIsNumber, module);
  }
  function shouldPrintRequireCycle(modules) {
    var regExps = global[__METRO_GLOBAL_PREFIX__ + "__requireCycleIgnorePatterns"];
    if (!Array.isArray(regExps)) {
      return true;
    }
    var isIgnored = module => module != null && regExps.some(regExp => regExp.test(module));
    return modules.every(module => !isIgnored(module));
  }
  function metroImportDefault(moduleId) {
    if (__DEV__ && typeof moduleId === "string") {
      var verboseName = moduleId;
      moduleId = getModuleIdForVerboseName(verboseName);
    }
    var moduleIdReallyIsNumber = moduleId;
    var maybeInitializedModule = modules.get(moduleIdReallyIsNumber);
    if (maybeInitializedModule && maybeInitializedModule.importedDefault !== EMPTY) {
      return maybeInitializedModule.importedDefault;
    }
    var exports = metroRequire(moduleIdReallyIsNumber);
    var importedDefault = exports && exports.__esModule ? exports.default : exports;
    var initializedModule = modules.get(moduleIdReallyIsNumber);
    return initializedModule.importedDefault = importedDefault;
  }
  metroRequire.importDefault = metroImportDefault;
  function metroImportAll(moduleId) {
    if (__DEV__ && typeof moduleId === "string") {
      var verboseName = moduleId;
      moduleId = getModuleIdForVerboseName(verboseName);
    }
    var moduleIdReallyIsNumber = moduleId;
    var maybeInitializedModule = modules.get(moduleIdReallyIsNumber);
    if (maybeInitializedModule && maybeInitializedModule.importedAll !== EMPTY) {
      return maybeInitializedModule.importedAll;
    }
    var exports = metroRequire(moduleIdReallyIsNumber);
    var importedAll;
    if (exports && exports.__esModule) {
      importedAll = exports;
    } else {
      importedAll = {};
      if (exports) {
        for (var key in exports) {
          if (hasOwnProperty.call(exports, key)) {
            importedAll[key] = exports[key];
          }
        }
      }
      importedAll.default = exports;
    }
    var initializedModule = modules.get(moduleIdReallyIsNumber);
    return initializedModule.importedAll = importedAll;
  }
  metroRequire.importAll = metroImportAll;
  metroRequire.context = function fallbackRequireContext() {
    if (__DEV__) {
      throw new Error("The experimental Metro feature `require.context` is not enabled in your project.\nThis can be enabled by setting the `transformer.unstable_allowRequireContext` property to `true` in your Metro configuration.");
    }
    throw new Error("The experimental Metro feature `require.context` is not enabled in your project.");
  };
  metroRequire.resolveWeak = function fallbackRequireResolveWeak() {
    if (__DEV__) {
      throw new Error("require.resolveWeak cannot be called dynamically. Ensure you are using the same version of `metro` and `metro-runtime`.");
    }
    throw new Error("require.resolveWeak cannot be called dynamically.");
  };
  var inGuard = false;
  function guardedLoadModule(moduleId, module) {
    if (!inGuard && global.ErrorUtils) {
      inGuard = true;
      var returnValue;
      try {
        returnValue = loadModuleImplementation(moduleId, module);
      } catch (e) {
        global.ErrorUtils.reportFatalError(e);
      }
      inGuard = false;
      return returnValue;
    } else {
      return loadModuleImplementation(moduleId, module);
    }
  }
  var ID_MASK_SHIFT = 16;
  var LOCAL_ID_MASK = ~0 >>> ID_MASK_SHIFT;
  function unpackModuleId(moduleId) {
    var segmentId = moduleId >>> ID_MASK_SHIFT;
    var localId = moduleId & LOCAL_ID_MASK;
    return {
      segmentId,
      localId
    };
  }
  metroRequire.unpackModuleId = unpackModuleId;
  function packModuleId(value) {
    return (value.segmentId << ID_MASK_SHIFT) + value.localId;
  }
  metroRequire.packModuleId = packModuleId;
  var moduleDefinersBySegmentID = [];
  var definingSegmentByModuleID = new Map();
  function registerSegment(segmentId, moduleDefiner, moduleIds) {
    moduleDefinersBySegmentID[segmentId] = moduleDefiner;
    if (__DEV__) {
      if (segmentId === 0 && moduleIds) {
        throw new Error("registerSegment: Expected moduleIds to be null for main segment");
      }
      if (segmentId !== 0 && !moduleIds) {
        throw new Error("registerSegment: Expected moduleIds to be passed for segment #" + segmentId);
      }
    }
    if (moduleIds) {
      moduleIds.forEach(moduleId => {
        if (!modules.has(moduleId) && !definingSegmentByModuleID.has(moduleId)) {
          definingSegmentByModuleID.set(moduleId, segmentId);
        }
      });
    }
  }
  function loadModuleImplementation(moduleId, module) {
    if (!module && moduleDefinersBySegmentID.length > 0) {
      var segmentId = definingSegmentByModuleID.get(moduleId) ?? 0;
      var definer = moduleDefinersBySegmentID[segmentId];
      if (definer != null) {
        definer(moduleId);
        module = modules.get(moduleId);
        definingSegmentByModuleID.delete(moduleId);
      }
    }
    var nativeRequire = global.nativeRequire;
    if (!module && nativeRequire) {
      var _unpackModuleId = unpackModuleId(moduleId),
        _segmentId = _unpackModuleId.segmentId,
        localId = _unpackModuleId.localId;
      nativeRequire(localId, _segmentId);
      module = modules.get(moduleId);
    }
    if (!module) {
      throw unknownModuleError(moduleId);
    }
    if (module.hasError) {
      throw module.error;
    }
    if (__DEV__) {
      var Systrace = requireSystrace();
      var Refresh = requireRefresh();
    }
    module.isInitialized = true;
    var _module = module,
      factory = _module.factory,
      dependencyMap = _module.dependencyMap;
    if (__DEV__) {
      initializingModuleIds.push(moduleId);
    }
    try {
      if (__DEV__) {
        Systrace.beginEvent("JS_require_" + (module.verboseName || moduleId));
      }
      var moduleObject = module.publicModule;
      if (__DEV__) {
        moduleObject.hot = module.hot;
        var prevRefreshReg = global.$RefreshReg$;
        var prevRefreshSig = global.$RefreshSig$;
        if (Refresh != null) {
          var RefreshRuntime = Refresh;
          global.$RefreshReg$ = (type, id) => {
            var prefixedModuleId = __METRO_GLOBAL_PREFIX__ + " " + moduleId + " " + id;
            RefreshRuntime.register(type, prefixedModuleId);
          };
          global.$RefreshSig$ = RefreshRuntime.createSignatureFunctionForTransform;
        }
      }
      moduleObject.id = moduleId;
      factory(global, metroRequire, metroImportDefault, metroImportAll, moduleObject, moduleObject.exports, dependencyMap);
      if (!__DEV__) {
        module.factory = undefined;
        module.dependencyMap = undefined;
      }
      if (__DEV__) {
        Systrace.endEvent();
        if (Refresh != null) {
          var prefixedModuleId = __METRO_GLOBAL_PREFIX__ + " " + moduleId;
          registerExportsForReactRefresh(Refresh, moduleObject.exports, prefixedModuleId);
        }
      }
      return moduleObject.exports;
    } catch (e) {
      module.hasError = true;
      module.error = e;
      module.isInitialized = false;
      module.publicModule.exports = undefined;
      throw e;
    } finally {
      if (__DEV__) {
        if (initializingModuleIds.pop() !== moduleId) {
          throw new Error("initializingModuleIds is corrupt; something is terribly wrong");
        }
        global.$RefreshReg$ = prevRefreshReg;
        global.$RefreshSig$ = prevRefreshSig;
      }
    }
  }
  function unknownModuleError(id) {
    var message = 'Requiring unknown module "' + id + '".';
    if (__DEV__) {
      message += " If you are sure the module exists, try restarting Metro. " + "You may also want to run `yarn` or `npm install`.";
    }
    return Error(message);
  }
  if (__DEV__) {
    metroRequire.Systrace = {
      beginEvent: () => {},
      endEvent: () => {}
    };
    metroRequire.getModules = () => {
      return modules;
    };
    var createHotReloadingObject = function () {
      var hot = {
        _acceptCallback: null,
        _disposeCallback: null,
        _didAccept: false,
        accept: callback => {
          hot._didAccept = true;
          hot._acceptCallback = callback;
        },
        dispose: callback => {
          hot._disposeCallback = callback;
        }
      };
      return hot;
    };
    var reactRefreshTimeout = null;
    var ensureModuleRegistered = function (moduleId) {
      if (modules.has(moduleId) || moduleDefinersBySegmentID.length === 0) {
        return;
      }
      var segmentId = definingSegmentByModuleID.get(moduleId) ?? 0;
      var definer = moduleDefinersBySegmentID[segmentId];
      if (definer != null) {
        definer(moduleId);
        definingSegmentByModuleID.delete(moduleId);
      }
    };
    var metroHotUpdateModule = function (id, factory, dependencyMap, inverseDependencies) {
      var mod = modules.get(id);
      if (!mod) {
        if (factory) {
          return;
        }
        throw unknownModuleError(id);
      }
      var forceFullRefreshPatterns = global[__METRO_GLOBAL_PREFIX__ + "__unstable_forceFullRefreshPatterns"];
      if (forceFullRefreshPatterns != null && Array.isArray(forceFullRefreshPatterns) && mod.verboseName != null && forceFullRefreshPatterns.some(pattern => pattern.test(mod.verboseName ?? ""))) {
        performFullRefresh("Module matched unstable_forceFullRefreshPatterns", {
          source: mod
        });
        return;
      }
      if (!mod.hasError && !mod.isInitialized) {
        mod.factory = factory;
        mod.dependencyMap = dependencyMap;
        return;
      }
      var Refresh = requireRefresh();
      var refreshBoundaryIDs = new Set();
      var didBailOut = false;
      var updatedModuleIDs;
      try {
        updatedModuleIDs = topologicalSort([id], pendingID => {
          ensureModuleRegistered(pendingID);
          var pendingModule = modules.get(pendingID);
          if (pendingModule == null) {
            return [];
          }
          var pendingHot = pendingModule.hot;
          if (pendingHot == null) {
            throw new Error("[Refresh] Expected module.hot to always exist in DEV.");
          }
          var canAccept = pendingHot._didAccept;
          if (!canAccept && Refresh != null) {
            var isBoundary = isReactRefreshBoundary(Refresh, pendingModule.publicModule.exports);
            if (isBoundary) {
              canAccept = true;
              refreshBoundaryIDs.add(pendingID);
            }
          }
          if (canAccept) {
            return [];
          }
          var parentIDs = inverseDependencies[pendingID];
          if (parentIDs.length === 0) {
            performFullRefresh("No root boundary", {
              source: mod,
              failed: pendingModule
            });
            didBailOut = true;
            return [];
          }
          return parentIDs;
        }, () => didBailOut).reverse();
      } catch (e) {
        if (e === CYCLE_DETECTED) {
          performFullRefresh("Dependency cycle", {
            source: mod
          });
          return;
        }
        throw e;
      }
      if (didBailOut) {
        return;
      }
      var seenModuleIDs = new Set();
      for (var i = 0; i < updatedModuleIDs.length; i++) {
        var updatedID = updatedModuleIDs[i];
        if (seenModuleIDs.has(updatedID)) {
          continue;
        }
        seenModuleIDs.add(updatedID);
        var updatedMod = modules.get(updatedID);
        if (updatedMod == null) {
          throw new Error("[Refresh] Expected to find the updated module.");
        }
        var prevExports = updatedMod.publicModule.exports;
        var didError = runUpdatedModule(updatedID, updatedID === id ? factory : undefined, updatedID === id ? dependencyMap : undefined);
        var nextExports = updatedMod.publicModule.exports;
        if (didError) {
          return;
        }
        if (refreshBoundaryIDs.has(updatedID)) {
          var isNoLongerABoundary = !isReactRefreshBoundary(Refresh, nextExports);
          var didInvalidate = shouldInvalidateReactRefreshBoundary(Refresh, prevExports, nextExports);
          if (isNoLongerABoundary || didInvalidate) {
            var parentIDs = inverseDependencies[updatedID];
            if (parentIDs.length === 0) {
              performFullRefresh(isNoLongerABoundary ? "No longer a boundary" : "Invalidated boundary", {
                source: mod,
                failed: updatedMod
              });
              return;
            }
            for (var j = 0; j < parentIDs.length; j++) {
              var parentID = parentIDs[j];
              ensureModuleRegistered(parentID);
              var parentMod = modules.get(parentID);
              if (parentMod == null) {
                throw new Error("[Refresh] Expected to find parent module.");
              }
              var canAcceptParent = isReactRefreshBoundary(Refresh, parentMod.publicModule.exports);
              if (canAcceptParent) {
                refreshBoundaryIDs.add(parentID);
                updatedModuleIDs.push(parentID);
              } else {
                performFullRefresh("Invalidated boundary", {
                  source: mod,
                  failed: parentMod
                });
                return;
              }
            }
          }
        }
      }
      if (Refresh != null) {
        if (reactRefreshTimeout == null) {
          reactRefreshTimeout = setTimeout(() => {
            reactRefreshTimeout = null;
            Refresh.performReactRefresh();
          }, 30);
        }
      }
    };
    var topologicalSort = function (roots, getEdges, earlyStop) {
      var result = [];
      var visited = new Set();
      var stack = new Set();
      function traverseDependentNodes(node) {
        if (stack.has(node)) {
          throw CYCLE_DETECTED;
        }
        if (visited.has(node)) {
          return;
        }
        visited.add(node);
        stack.add(node);
        var dependentNodes = getEdges(node);
        if (earlyStop(node)) {
          stack.delete(node);
          return;
        }
        dependentNodes.forEach(dependent => {
          traverseDependentNodes(dependent);
        });
        stack.delete(node);
        result.push(node);
      }
      roots.forEach(root => {
        traverseDependentNodes(root);
      });
      return result;
    };
    var runUpdatedModule = function (id, factory, dependencyMap) {
      var mod = modules.get(id);
      if (mod == null) {
        throw new Error("[Refresh] Expected to find the module.");
      }
      var hot = mod.hot;
      if (!hot) {
        throw new Error("[Refresh] Expected module.hot to always exist in DEV.");
      }
      if (hot._disposeCallback) {
        try {
          hot._disposeCallback();
        } catch (error) {
          console.error(`Error while calling dispose handler for module ${id}: `, error);
        }
      }
      if (factory) {
        mod.factory = factory;
      }
      if (dependencyMap) {
        mod.dependencyMap = dependencyMap;
      }
      mod.hasError = false;
      mod.error = undefined;
      mod.importedAll = EMPTY;
      mod.importedDefault = EMPTY;
      mod.isInitialized = false;
      var prevExports = mod.publicModule.exports;
      mod.publicModule.exports = {};
      hot._didAccept = false;
      hot._acceptCallback = null;
      hot._disposeCallback = null;
      metroRequire(id);
      if (mod.hasError) {
        mod.hasError = false;
        mod.isInitialized = true;
        mod.error = null;
        mod.publicModule.exports = prevExports;
        return true;
      }
      if (hot._acceptCallback) {
        try {
          hot._acceptCallback();
        } catch (error) {
          console.error(`Error while calling accept handler for module ${id}: `, error);
        }
      }
      return false;
    };
    var performFullRefresh = (reason, modules) => {
      if (typeof window !== "undefined" && window.location != null && typeof window.location.reload === "function") {
        window.location.reload();
      } else {
        var Refresh = requireRefresh();
        if (Refresh != null) {
          var sourceName = modules.source?.verboseName ?? "unknown";
          var failedName = modules.failed?.verboseName ?? "unknown";
          Refresh.performFullRefresh(`Fast Refresh - ${reason} <${sourceName}> <${failedName}>`);
        } else {
          console.warn("Could not reload the application after an edit.");
        }
      }
    };
    var isExportSafeToAccess = (moduleExports, key) => {
      return moduleExports?.__esModule || Object.getOwnPropertyDescriptor(moduleExports, key)?.get == null;
    };
    var isReactRefreshBoundary = function (Refresh, moduleExports) {
      if (Refresh.isLikelyComponentType(moduleExports)) {
        return true;
      }
      if (moduleExports == null || typeof moduleExports !== "object") {
        return false;
      }
      var hasExports = false;
      var areAllExportsComponents = true;
      for (var key in moduleExports) {
        hasExports = true;
        if (key === "__esModule") {
          continue;
        } else if (!isExportSafeToAccess(moduleExports, key)) {
          return false;
        }
        var exportValue = moduleExports[key];
        if (!Refresh.isLikelyComponentType(exportValue)) {
          areAllExportsComponents = false;
        }
      }
      return hasExports && areAllExportsComponents;
    };
    var shouldInvalidateReactRefreshBoundary = (Refresh, prevExports, nextExports) => {
      var prevSignature = getRefreshBoundarySignature(Refresh, prevExports);
      var nextSignature = getRefreshBoundarySignature(Refresh, nextExports);
      if (prevSignature.length !== nextSignature.length) {
        return true;
      }
      for (var i = 0; i < nextSignature.length; i++) {
        if (prevSignature[i] !== nextSignature[i]) {
          return true;
        }
      }
      return false;
    };
    var getRefreshBoundarySignature = (Refresh, moduleExports) => {
      var signature = [];
      signature.push(Refresh.getFamilyByType(moduleExports));
      if (moduleExports == null || typeof moduleExports !== "object") {
        return signature;
      }
      for (var key in moduleExports) {
        if (key === "__esModule") {
          continue;
        } else if (!isExportSafeToAccess(moduleExports, key)) {
          continue;
        }
        var exportValue = moduleExports[key];
        signature.push(key);
        signature.push(Refresh.getFamilyByType(exportValue));
      }
      return signature;
    };
    var registerExportsForReactRefresh = (Refresh, moduleExports, moduleID) => {
      Refresh.register(moduleExports, moduleID + " %exports%");
      if (moduleExports == null || typeof moduleExports !== "object") {
        return;
      }
      for (var key in moduleExports) {
        if (!isExportSafeToAccess(moduleExports, key)) {
          continue;
        }
        var exportValue = moduleExports[key];
        var typeID = moduleID + " %exports% " + key;
        Refresh.register(exportValue, typeID);
      }
    };
    global.__accept = metroHotUpdateModule;
  }
  if (__DEV__) {
    var requireSystrace = function requireSystrace() {
      return global[__METRO_GLOBAL_PREFIX__ + "__SYSTRACE"] || metroRequire.Systrace;
    };
    var requireRefresh = function requireRefresh() {
      return global[__METRO_GLOBAL_PREFIX__ + "__ReactRefresh"] || global[global.__METRO_GLOBAL_PREFIX__ + "__ReactRefresh"] || metroRequire.Refresh;
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof global !== 'undefined' ? global : typeof window !== 'undefined' ? window : this);
(function (global) {
  /**
   * Copyright (c) Meta Platforms, Inc. and affiliates.
   *
   * This source code is licensed under the MIT license found in the
   * LICENSE file in the root directory of this source tree.
   *
   * @format
   * 
   * @nolint
   * @polyfill
   */

  'use client';

  /* eslint-disable no-shadow, eqeqeq, no-unused-vars, no-control-regex  */

  /**
   * This pipes all of our console logging functions to native logging so that
   * JavaScript errors in required modules show up in Xcode via NSLog.
   */
  var inspect = function () {
    // Copyright Joyent, Inc. and other Node contributors.
    //
    // Permission is hereby granted, free of charge, to any person obtaining a
    // copy of this software and associated documentation files (the
    // "Software"), to deal in the Software without restriction, including
    // without limitation the rights to use, copy, modify, merge, publish,
    // distribute, sublicense, and/or sell copies of the Software, and to permit
    // persons to whom the Software is furnished to do so, subject to the
    // following conditions:
    //
    // The above copyright notice and this permission notice shall be included
    // in all copies or substantial portions of the Software.
    //
    // THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS
    // OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
    // MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN
    // NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
    // DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
    // OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE
    // USE OR OTHER DEALINGS IN THE SOFTWARE.
    //
    // https://github.com/joyent/node/blob/master/lib/util.js

    function inspect(obj, opts) {
      var ctx = {
        seen: [],
        formatValueCalls: 0,
        stylize: stylizeNoColor
      };
      return formatValue(ctx, obj, opts.depth);
    }
    function stylizeNoColor(str, styleType) {
      return str;
    }
    function arrayToHash(array) {
      var hash = {};
      array.forEach(function (val, idx) {
        hash[val] = true;
      });
      return hash;
    }
    function formatValue(ctx, value, recurseTimes) {
      ctx.formatValueCalls++;
      if (ctx.formatValueCalls > 200) {
        return `[TOO BIG formatValueCalls ${ctx.formatValueCalls} exceeded limit of 200]`;
      }

      // Primitive types cannot have properties
      var primitive = formatPrimitive(ctx, value);
      if (primitive) {
        return primitive;
      }

      // Look up the keys of the object.
      var keys = Object.keys(value);
      var visibleKeys = arrayToHash(keys);

      // IE doesn't make error fields non-enumerable
      // http://msdn.microsoft.com/en-us/library/ie/dww52sbt(v=vs.94).aspx
      if (isError(value) && (keys.indexOf('message') >= 0 || keys.indexOf('description') >= 0)) {
        return formatError(value);
      }

      // Some type of object without properties can be shortcutted.
      if (keys.length === 0) {
        if (isFunction(value)) {
          var name = value.name ? ': ' + value.name : '';
          return ctx.stylize('[Function' + name + ']', 'special');
        }
        if (isRegExp(value)) {
          return ctx.stylize(RegExp.prototype.toString.call(value), 'regexp');
        }
        if (isDate(value)) {
          return ctx.stylize(Date.prototype.toString.call(value), 'date');
        }
        if (isError(value)) {
          return formatError(value);
        }
      }
      var base = '',
        array = false,
        braces = ['{', '}'];

      // Make Array say that they are Array
      if (isArray(value)) {
        array = true;
        braces = ['[', ']'];
      }

      // Make functions say that they are functions
      if (isFunction(value)) {
        var n = value.name ? ': ' + value.name : '';
        base = ' [Function' + n + ']';
      }

      // Make RegExps say that they are RegExps
      if (isRegExp(value)) {
        base = ' ' + RegExp.prototype.toString.call(value);
      }

      // Make dates with properties first say the date
      if (isDate(value)) {
        base = ' ' + Date.prototype.toUTCString.call(value);
      }

      // Make error with message first say the error
      if (isError(value)) {
        base = ' ' + formatError(value);
      }
      if (keys.length === 0 && (!array || value.length == 0)) {
        return braces[0] + base + braces[1];
      }
      if (recurseTimes < 0) {
        if (isRegExp(value)) {
          return ctx.stylize(RegExp.prototype.toString.call(value), 'regexp');
        } else {
          return ctx.stylize('[Object]', 'special');
        }
      }
      ctx.seen.push(value);
      var output;
      if (array) {
        output = formatArray(ctx, value, recurseTimes, visibleKeys, keys);
      } else {
        output = keys.map(function (key) {
          return formatProperty(ctx, value, recurseTimes, visibleKeys, key, array);
        });
      }
      ctx.seen.pop();
      return reduceToSingleString(output, base, braces);
    }
    function formatPrimitive(ctx, value) {
      if (isUndefined(value)) return ctx.stylize('undefined', 'undefined');
      if (isString(value)) {
        var simple = "'" + JSON.stringify(value).replace(/^"|"$/g, '').replace(/'/g, "\\'").replace(/\\"/g, '"') + "'";
        return ctx.stylize(simple, 'string');
      }
      if (isNumber(value)) return ctx.stylize('' + value, 'number');
      if (isBoolean(value)) return ctx.stylize('' + value, 'boolean');
      // For some reason typeof null is "object", so special case here.
      if (isNull(value)) return ctx.stylize('null', 'null');
    }
    function formatError(value) {
      return '[' + Error.prototype.toString.call(value) + ']';
    }
    function formatArray(ctx, value, recurseTimes, visibleKeys, keys) {
      var output = [];
      for (var i = 0, l = value.length; i < l; ++i) {
        if (hasOwnProperty(value, String(i))) {
          output.push(formatProperty(ctx, value, recurseTimes, visibleKeys, String(i), true));
        } else {
          output.push('');
        }
      }
      keys.forEach(function (key) {
        if (!key.match(/^\d+$/)) {
          output.push(formatProperty(ctx, value, recurseTimes, visibleKeys, key, true));
        }
      });
      return output;
    }
    function formatProperty(ctx, value, recurseTimes, visibleKeys, key, array) {
      var name, str, desc;
      desc = Object.getOwnPropertyDescriptor(value, key) || {
        value: value[key]
      };
      if (desc.get) {
        if (desc.set) {
          str = ctx.stylize('[Getter/Setter]', 'special');
        } else {
          str = ctx.stylize('[Getter]', 'special');
        }
      } else {
        if (desc.set) {
          str = ctx.stylize('[Setter]', 'special');
        }
      }
      if (!hasOwnProperty(visibleKeys, key)) {
        name = '[' + key + ']';
      }
      if (!str) {
        if (ctx.seen.indexOf(desc.value) < 0) {
          if (isNull(recurseTimes)) {
            str = formatValue(ctx, desc.value, null);
          } else {
            str = formatValue(ctx, desc.value, recurseTimes - 1);
          }
          if (str.indexOf('\n') > -1) {
            if (array) {
              str = str.split('\n').map(function (line) {
                return '  ' + line;
              }).join('\n').slice(2);
            } else {
              str = '\n' + str.split('\n').map(function (line) {
                return '   ' + line;
              }).join('\n');
            }
          }
        } else {
          str = ctx.stylize('[Circular]', 'special');
        }
      }
      if (isUndefined(name)) {
        if (array && key.match(/^\d+$/)) {
          return str;
        }
        name = JSON.stringify('' + key);
        if (name.match(/^"([a-zA-Z_][a-zA-Z_0-9]*)"$/)) {
          name = name.slice(1, name.length - 1);
          name = ctx.stylize(name, 'name');
        } else {
          name = name.replace(/'/g, "\\'").replace(/\\"/g, '"').replace(/(^"|"$)/g, "'");
          name = ctx.stylize(name, 'string');
        }
      }
      return name + ': ' + str;
    }
    function reduceToSingleString(output, base, braces) {
      var numLinesEst = 0;
      var length = output.reduce(function (prev, cur) {
        numLinesEst++;
        if (cur.indexOf('\n') >= 0) numLinesEst++;
        return prev + cur.replace(/\u001b\[\d\d?m/g, '').length + 1;
      }, 0);
      if (length > 60) {
        return braces[0] + (base === '' ? '' : base + '\n ') + ' ' + output.join(',\n  ') + ' ' + braces[1];
      }
      return braces[0] + base + ' ' + output.join(', ') + ' ' + braces[1];
    }

    // NOTE: These type checking functions intentionally don't use `instanceof`
    // because it is fragile and can be easily faked with `Object.create()`.
    function isArray(ar) {
      return Array.isArray(ar);
    }
    function isBoolean(arg) {
      return typeof arg === 'boolean';
    }
    function isNull(arg) {
      return arg === null;
    }
    function isNullOrUndefined(arg) {
      return arg == null;
    }
    function isNumber(arg) {
      return typeof arg === 'number';
    }
    function isString(arg) {
      return typeof arg === 'string';
    }
    function isSymbol(arg) {
      return typeof arg === 'symbol';
    }
    function isUndefined(arg) {
      return arg === void 0;
    }
    function isRegExp(re) {
      return isObject(re) && objectToString(re) === '[object RegExp]';
    }
    function isObject(arg) {
      return typeof arg === 'object' && arg !== null;
    }
    function isDate(d) {
      return isObject(d) && objectToString(d) === '[object Date]';
    }
    function isError(e) {
      return isObject(e) && (objectToString(e) === '[object Error]' || e instanceof Error);
    }
    function isFunction(arg) {
      return typeof arg === 'function';
    }
    function objectToString(o) {
      return Object.prototype.toString.call(o);
    }
    function hasOwnProperty(obj, prop) {
      return Object.prototype.hasOwnProperty.call(obj, prop);
    }
    return inspect;
  }();
  var INDEX_COLUMN_NAME = '(index)';
  var LOG_LEVELS = {
    trace: 0,
    info: 1,
    warn: 2,
    error: 3
  };
  function getNativeLogFunction(level) {
    return function () {
      var str;
      if (arguments.length === 1 && typeof arguments[0] === 'string') {
        str = arguments[0];
      } else {
        str = Array.prototype.map.call(arguments, function (arg) {
          return inspect(arg, {
            depth: 10
          });
        }).join(', ');
      }

      // TRICKY
      // If more than one argument is provided, the code above collapses them all
      // into a single formatted string. This transform wraps string arguments in
      // single quotes (e.g. "foo" -> "'foo'") which then breaks the "Warning:"
      // check below. So it's important that we look at the first argument, rather
      // than the formatted argument string.
      var firstArg = arguments[0];
      var logLevel = level;
      if (typeof firstArg === 'string' && firstArg.slice(0, 9) === 'Warning: ' && logLevel >= LOG_LEVELS.error) {
        // React warnings use console.error so that a stack trace is shown,
        // but we don't (currently) want these to show a redbox
        // (Note: Logic duplicated in ExceptionsManager.js.)
        logLevel = LOG_LEVELS.warn;
      }
      if (groupStack.length) {
        str = groupFormat('', str);
      }
      global.nativeLoggingHook(str, logLevel);
    };
  }
  function repeat(element, n) {
    return Array.apply(null, Array(n)).map(function () {
      return element;
    });
  }
  function formatCellValue(cell, key) {
    if (key === INDEX_COLUMN_NAME) {
      return cell[key];
    }
    if (cell.hasOwnProperty(key)) {
      var cellValue = cell[key];
      switch (typeof cellValue) {
        case 'function':
          return 'ƒ';
        case 'string':
          return "'" + cellValue + "'";
        case 'object':
          return cellValue == null ? 'null' : '{…}';
      }
      return String(cellValue);
    }
    return '';
  }
  function consoleTablePolyfill(data, columns) {
    var rows;

    // convert object -> array
    if (Array.isArray(data)) {
      rows = data.map((row, index) => {
        var processedRow = {};
        processedRow[INDEX_COLUMN_NAME] = String(index);
        Object.assign(processedRow, row);
        return processedRow;
      });
    } else {
      rows = [];
      for (var key in data) {
        if (data.hasOwnProperty(key)) {
          var processedRow = {};
          processedRow[INDEX_COLUMN_NAME] = key;
          Object.assign(processedRow, data[key]);
          rows.push(processedRow);
        }
      }
    }
    if (rows.length === 0) {
      global.nativeLoggingHook('', LOG_LEVELS.info);
      return;
    }
    if (Array.isArray(columns)) {
      columns = [INDEX_COLUMN_NAME].concat(columns);
    } else {
      columns = Array.from(rows.reduce((columnSet, row) => {
        Object.keys(row).forEach(key => columnSet.add(key));
        return columnSet;
      }, new Set()));
    }
    var stringRows = [];
    var columnWidths = [];

    // Convert each cell to a string. Also
    // figure out max cell width for each column
    columns.forEach(function (k, i) {
      columnWidths[i] = k.length;
      for (var j = 0; j < rows.length; j++) {
        var cellStr = formatCellValue(rows[j], k);
        stringRows[j] = stringRows[j] || [];
        stringRows[j][i] = cellStr;
        columnWidths[i] = Math.max(columnWidths[i], cellStr.length);
      }
    });

    // Join all elements in the row into a single string with | separators
    // (appends extra spaces to each cell to make separators  | aligned)
    function joinRow(row, space) {
      var cells = row.map(function (cell, i) {
        var extraSpaces = repeat(' ', columnWidths[i] - cell.length).join('');
        return cell + extraSpaces;
      });
      space = space || ' ';
      return '| ' + cells.join(space + '|' + space) + ' |';
    }
    var separators = columnWidths.map(function (columnWidth) {
      return repeat('-', columnWidth).join('');
    });
    var separatorRow = joinRow(separators);
    var header = joinRow(columns);
    var table = [header, separatorRow];
    for (var i = 0; i < rows.length; i++) {
      table.push(joinRow(stringRows[i]));
    }

    // Notice extra empty line at the beginning.
    // Native logging hook adds "RCTLog >" at the front of every
    // logged string, which would shift the header and screw up
    // the table
    global.nativeLoggingHook('\n' + table.join('\n'), LOG_LEVELS.info);
  }
  var GROUP_PAD = '\u2502'; // Box light vertical
  var GROUP_OPEN = '\u2510'; // Box light down+left
  var GROUP_CLOSE = '\u2518'; // Box light up+left

  var groupStack = [];
  function groupFormat(prefix, msg) {
    // Insert group formatting before the console message
    return groupStack.join('') + prefix + ' ' + (msg || '');
  }
  function consoleGroupPolyfill(label) {
    global.nativeLoggingHook(groupFormat(GROUP_OPEN, label), LOG_LEVELS.info);
    groupStack.push(GROUP_PAD);
  }
  function consoleGroupCollapsedPolyfill(label) {
    global.nativeLoggingHook(groupFormat(GROUP_CLOSE, label), LOG_LEVELS.info);
    groupStack.push(GROUP_PAD);
  }
  function consoleGroupEndPolyfill() {
    groupStack.pop();
    global.nativeLoggingHook(groupFormat(GROUP_CLOSE), LOG_LEVELS.info);
  }
  function consoleAssertPolyfill(expression, label) {
    if (!expression) {
      global.nativeLoggingHook('Assertion failed: ' + label, LOG_LEVELS.error);
    }
  }
  function stub() {}

  // https://developer.chrome.com/docs/devtools/console/api#createtask
  function consoleCreateTaskStub() {
    return {
      run: cb => cb()
    };
  }
  if (global.nativeLoggingHook) {
    var originalConsole = global.console;
    // Preserve the original `console` as `originalConsole`
    if (__DEV__ && originalConsole) {
      var descriptor = Object.getOwnPropertyDescriptor(global, 'console');
      if (descriptor) {
        Object.defineProperty(global, 'originalConsole', descriptor);
      }
    }
    global.console = {
      time: stub,
      timeEnd: stub,
      timeStamp: stub,
      count: stub,
      countReset: stub,
      createTask: consoleCreateTaskStub,
      ...(originalConsole ?? {}),
      error: getNativeLogFunction(LOG_LEVELS.error),
      info: getNativeLogFunction(LOG_LEVELS.info),
      log: getNativeLogFunction(LOG_LEVELS.info),
      warn: getNativeLogFunction(LOG_LEVELS.warn),
      trace: getNativeLogFunction(LOG_LEVELS.trace),
      debug: getNativeLogFunction(LOG_LEVELS.trace),
      table: consoleTablePolyfill,
      group: consoleGroupPolyfill,
      groupEnd: consoleGroupEndPolyfill,
      groupCollapsed: consoleGroupCollapsedPolyfill,
      assert: consoleAssertPolyfill
    };

    // TODO(T206796580): This was copy-pasted from ExceptionsManager.js
    // Delete the copy there after the c++ pipeline is rolled out everywhere.
    if (global.RN$useAlwaysAvailableJSErrorHandling === true) {
      var stringifySafe = function (arg) {
        return inspect(arg, {
          depth: 10
        }).replace(/\n\s*/g, ' ');
      };
      var originalConsoleError = console.error;
      console.error = function (...args) {
        originalConsoleError.apply(this, args);
        if (console.reportErrorsAsExceptions === false) {
          return;
        }
        if (global.RN$inExceptionHandler?.()) {
          return;
        }
        var error;
        var firstArg = args[0];
        if (firstArg?.stack) {
          // RN$handleException will console.error this with high enough fidelity.
          error = firstArg;
        } else {
          if (typeof firstArg === 'string' && firstArg.startsWith('Warning: ')) {
            // React warnings use console.error so that a stack trace is shown, but
            // we don't (currently) want these to show a redbox
            return;
          }
          var message = args.map(arg => typeof arg === 'string' ? arg : stringifySafe(arg)).join(' ');
          error = new Error(message);
          error.name = 'console.error';
        }
        var isFatal = false;
        var reportToConsole = false;
        global.RN$handleException(error, isFatal, reportToConsole);
      };
    }
    Object.defineProperty(console, '_isPolyfilled', {
      value: true,
      enumerable: false
    });

    // If available, also call the original `console` method since that is
    // sometimes useful. Ex: on OS X, this will let you see rich output in
    // the Safari Web Inspector console.
    if (__DEV__ && originalConsole) {
      Object.keys(console).forEach(methodName => {
        var reactNativeMethod = console[methodName];
        if (originalConsole[methodName] && reactNativeMethod !== originalConsole[methodName]) {
          console[methodName] = function () {
            originalConsole[methodName](...arguments);
            reactNativeMethod.apply(console, arguments);
          };
        }
      });

      // The following methods are not supported by this polyfill but
      // we still should pass them to original console if they are
      // supported by it.
      ['clear', 'dir', 'dirxml', 'profile', 'profileEnd'].forEach(methodName => {
        if (typeof originalConsole[methodName] === 'function') {
          console[methodName] = function () {
            originalConsole[methodName](...arguments);
          };
        }
      });
    }
  } else if (!global.console) {
    var log = global.print || stub;
    global.console = {
      debug: log,
      error: log,
      info: log,
      log: log,
      trace: log,
      warn: log,
      assert(expression, label) {
        if (!expression) {
          log('Assertion failed: ' + label);
        }
      },
      clear: stub,
      count: stub,
      countReset: stub,
      dir: stub,
      dirxml: stub,
      group: stub,
      groupCollapsed: stub,
      groupEnd: stub,
      profile: stub,
      profileEnd: stub,
      table: stub,
      time: stub,
      timeEnd: stub,
      timeStamp: stub,
      createTask: consoleCreateTaskStub
    };
    Object.defineProperty(console, '_isPolyfilled', {
      value: true,
      enumerable: false
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof global !== 'undefined' ? global : typeof window !== 'undefined' ? window : this);
(function (global) {
  var _inGuard = 0;
  var _globalHandler = global.RN$useAlwaysAvailableJSErrorHandling === true ? global.RN$handleException : (e, isFatal) => {
    throw e;
  };
  var ErrorUtils = {
    setGlobalHandler(fun) {
      _globalHandler = fun;
    },
    getGlobalHandler() {
      return _globalHandler;
    },
    reportError(error) {
      _globalHandler && _globalHandler(error, false);
    },
    reportFatalError(error) {
      _globalHandler && _globalHandler(error, true);
    },
    applyWithGuard(fun, context, args, unused_onError, unused_name) {
      try {
        _inGuard++;
        return fun.apply(context, args);
      } catch (e) {
        ErrorUtils.reportError(e);
      } finally {
        _inGuard--;
      }
      return null;
    },
    applyWithGuardIfNeeded(fun, context, args) {
      if (ErrorUtils.inGuard()) {
        return fun.apply(context, args);
      } else {
        ErrorUtils.applyWithGuard(fun, context, args);
      }
      return null;
    },
    inGuard() {
      return !!_inGuard;
    },
    guard(fun, name, context) {
      if (typeof fun !== 'function') {
        console.warn('A function must be passed to ErrorUtils.guard, got ', fun);
        return null;
      }
      var guardName = name ?? fun.name ?? '<generated guard>';
      function guarded(...args) {
        return ErrorUtils.applyWithGuard(fun, context ?? this, args, null, guardName);
      }
      return guarded;
    }
  };
  global.ErrorUtils = ErrorUtils;
})(typeof globalThis !== 'undefined' ? globalThis : typeof global !== 'undefined' ? global : typeof window !== 'undefined' ? window : this);
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  var _interopRequireDefault = require(_dependencyMap[0], "@babel/runtime/helpers/interopRequireDefault");
  var _reactNative = require(_dependencyMap[1], "react-native");
  var _reactNativeConfig = _interopRequireDefault(require(_dependencyMap[2], "react-native-config"));
  global.__DEMO_BUILD__ = _reactNativeConfig.default.DEMO_BUILD === 'true';
  _reactNative.AppRegistry.registerComponent('EnergyHub', () => require(_dependencyMap[3], "./src/application/App").default);
},0,[1,2,624,626],"index.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  function _interopRequireDefault(e) {
    return e && e.__esModule ? e : {
      "default": e
    };
  }
  module.exports = _interopRequireDefault, module.exports.__esModule = true, module.exports["default"] = module.exports;
},1,null,"node_modules/@babel/runtime/helpers/interopRequireDefault.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  'use strict';
  'use client';

  module.exports = {
    get ActivityIndicator() {
      return require(_dependencyMap[0], "./Libraries/Components/ActivityIndicator/ActivityIndicator").default;
    },
    get Button() {
      return require(_dependencyMap[1], "./Libraries/Components/Button").default;
    },
    get DrawerLayoutAndroid() {
      require(_dependencyMap[2], "./Libraries/Utilities/warnOnce").default('drawer-layout-android-deprecated', 'DrawerLayoutAndroid is deprecated and will be removed in a future release. ' + "Use 'react-native-drawer-layout' instead. " + 'See https://reactnavigation.org/docs/drawer-layout/');
      return require(_dependencyMap[3], "./Libraries/Components/DrawerAndroid/DrawerLayoutAndroid").default;
    },
    get EventEmitter() {
      return require(_dependencyMap[4], "./Libraries/vendor/emitter/EventEmitter").default;
    },
    get FlatList() {
      return require(_dependencyMap[5], "./Libraries/Lists/FlatList").default;
    },
    get Image() {
      return require(_dependencyMap[6], "./Libraries/Image/Image").default;
    },
    get ImageBackground() {
      require(_dependencyMap[2], "./Libraries/Utilities/warnOnce").default('image-background-deprecated', 'ImageBackground is deprecated and will be removed in a future release. ' + 'Use a View with an absolutely positioned Image instead. ' + 'See https://reactnative.dev/docs/imagebackground');
      return require(_dependencyMap[7], "./Libraries/Image/ImageBackground").default;
    },
    get InputAccessoryView() {
      require(_dependencyMap[2], "./Libraries/Utilities/warnOnce").default('input-accessory-view-deprecated', 'InputAccessoryView is deprecated and will be removed in a future release.');
      return require(_dependencyMap[8], "./Libraries/Components/TextInput/InputAccessoryView").default;
    },
    get KeyboardAvoidingView() {
      return require(_dependencyMap[9], "./Libraries/Components/Keyboard/KeyboardAvoidingView").default;
    },
    get experimental_LayoutConformance() {
      return require(_dependencyMap[10], "./Libraries/Components/LayoutConformance/LayoutConformance").default;
    },
    get Modal() {
      return require(_dependencyMap[11], "./Libraries/Modal/Modal").default;
    },
    get unstable_NativeText() {
      return require(_dependencyMap[12], "./Libraries/Text/TextNativeComponent").NativeText;
    },
    get unstable_NativeView() {
      return require(_dependencyMap[13], "./Libraries/Components/View/ViewNativeComponent").default;
    },
    get Pressable() {
      return require(_dependencyMap[14], "./Libraries/Components/Pressable/Pressable").default;
    },
    get ProgressBarAndroid() {
      require(_dependencyMap[2], "./Libraries/Utilities/warnOnce").default('progress-bar-android-moved', 'ProgressBarAndroid has been extracted from react-native core and will be removed in a future release. ' + "It can now be installed and imported from '@react-native-community/progress-bar-android' instead of 'react-native'. " + 'See https://github.com/react-native-progress-view/progress-bar-android');
      return require(_dependencyMap[15], "./Libraries/Components/ProgressBarAndroid/ProgressBarAndroid").default;
    },
    get RefreshControl() {
      return require(_dependencyMap[16], "./Libraries/Components/RefreshControl/RefreshControl").default;
    },
    get SafeAreaView() {
      require(_dependencyMap[2], "./Libraries/Utilities/warnOnce").default('safe-area-view-deprecated', 'SafeAreaView has been deprecated and will be removed in a future release. ' + "Please use 'react-native-safe-area-context' instead. " + 'See https://github.com/AppAndFlow/react-native-safe-area-context');
      return require(_dependencyMap[17], "./Libraries/Components/SafeAreaView/SafeAreaView").default;
    },
    get ScrollView() {
      return require(_dependencyMap[18], "./Libraries/Components/ScrollView/ScrollView").default;
    },
    get SectionList() {
      return require(_dependencyMap[19], "./Libraries/Lists/SectionList").default;
    },
    get StatusBar() {
      return require(_dependencyMap[20], "./Libraries/Components/StatusBar/StatusBar").default;
    },
    get Switch() {
      return require(_dependencyMap[21], "./Libraries/Components/Switch/Switch").default;
    },
    get Text() {
      return require(_dependencyMap[22], "./Libraries/Text/Text").default;
    },
    get unstable_TextAncestorContext() {
      return require(_dependencyMap[23], "./Libraries/Text/TextAncestorContext").default;
    },
    get TextInput() {
      return require(_dependencyMap[24], "./Libraries/Components/TextInput/TextInput").default;
    },
    get TouchableHighlight() {
      return require(_dependencyMap[25], "./Libraries/Components/Touchable/TouchableHighlight").default;
    },
    get TouchableNativeFeedback() {
      return require(_dependencyMap[26], "./Libraries/Components/Touchable/TouchableNativeFeedback").default;
    },
    get TouchableOpacity() {
      return require(_dependencyMap[27], "./Libraries/Components/Touchable/TouchableOpacity").default;
    },
    get TouchableWithoutFeedback() {
      return require(_dependencyMap[28], "./Libraries/Components/Touchable/TouchableWithoutFeedback").default;
    },
    get View() {
      return require(_dependencyMap[29], "./Libraries/Components/View/View").default;
    },
    get VirtualizedList() {
      return require(_dependencyMap[30], "./Libraries/Lists/VirtualizedList").default;
    },
    get VirtualizedSectionList() {
      return require(_dependencyMap[31], "./Libraries/Lists/VirtualizedSectionList").default;
    },
    get unstable_VirtualView() {
      return require(_dependencyMap[32], "./src/private/components/virtualview/VirtualView").default;
    },
    get unstable_VirtualArray() {
      return require(_dependencyMap[33], "./src/private/components/virtualcollection/Virtual").VirtualArray;
    },
    get unstable_createVirtualCollectionView() {
      return require(_dependencyMap[34], "./src/private/components/virtualcollection/VirtualCollectionView").createVirtualCollectionView;
    },
    get unstable_VirtualColumn() {
      return require(_dependencyMap[35], "./src/private/components/virtualcollection/column/VirtualColumn").default;
    },
    get unstable_VirtualColumnGenerator() {
      return require(_dependencyMap[36], "./src/private/components/virtualcollection/column/VirtualColumnGenerator").default;
    },
    get unstable_VirtualRow() {
      return require(_dependencyMap[37], "./src/private/components/virtualcollection/row/VirtualRow").default;
    },
    get unstable_getScrollParent() {
      return require(_dependencyMap[38], "./src/private/components/virtualcollection/dom/getScrollParent").default;
    },
    get unstable_DEFAULT_INITIAL_NUM_TO_RENDER() {
      return require(_dependencyMap[39], "./src/private/components/virtualcollection/FlingConstants").DEFAULT_INITIAL_NUM_TO_RENDER;
    },
    get AccessibilityInfo() {
      return require(_dependencyMap[40], "./Libraries/Components/AccessibilityInfo/AccessibilityInfo").default;
    },
    get ActionSheetIOS() {
      return require(_dependencyMap[41], "./Libraries/ActionSheetIOS/ActionSheetIOS").default;
    },
    get Alert() {
      return require(_dependencyMap[42], "./Libraries/Alert/Alert").default;
    },
    get Animated() {
      return require(_dependencyMap[43], "./Libraries/Animated/Animated").default;
    },
    get Appearance() {
      return require(_dependencyMap[44], "./Libraries/Utilities/Appearance");
    },
    get AppRegistry() {
      return require(_dependencyMap[45], "./Libraries/ReactNative/AppRegistry").AppRegistry;
    },
    get AppState() {
      return require(_dependencyMap[46], "./Libraries/AppState/AppState").default;
    },
    get AssetRegistry() {
      return require(_dependencyMap[47], "./src/private/assets/AssetRegistry").AssetRegistry;
    },
    get BackHandler() {
      return require(_dependencyMap[48], "./Libraries/Utilities/BackHandler").default;
    },
    get Clipboard() {
      require(_dependencyMap[2], "./Libraries/Utilities/warnOnce").default('clipboard-moved', 'Clipboard has been extracted from react-native core and will be removed in a future release. ' + "It can now be installed and imported from '@react-native-clipboard/clipboard' instead of 'react-native'. " + 'See https://github.com/react-native-clipboard/clipboard');
      return require(_dependencyMap[49], "./Libraries/Components/Clipboard/Clipboard").default;
    },
    get codegenNativeCommands() {
      return require(_dependencyMap[50], "./Libraries/Utilities/codegenNativeCommands").default;
    },
    get codegenNativeComponent() {
      return require(_dependencyMap[51], "./Libraries/Utilities/codegenNativeComponent").default;
    },
    get DeviceEventEmitter() {
      return require(_dependencyMap[52], "./Libraries/EventEmitter/RCTDeviceEventEmitter").default;
    },
    get DeviceInfo() {
      return require(_dependencyMap[53], "./Libraries/Utilities/DeviceInfo").default;
    },
    get DevMenu() {
      return require(_dependencyMap[54], "./src/private/devsupport/devmenu/DevMenu").default;
    },
    get DevSettings() {
      return require(_dependencyMap[55], "./Libraries/Utilities/DevSettings").default;
    },
    get Dimensions() {
      return require(_dependencyMap[56], "./Libraries/Utilities/Dimensions").default;
    },
    get DynamicColorIOS() {
      return require(_dependencyMap[57], "./Libraries/StyleSheet/PlatformColorValueTypesIOS").DynamicColorIOS;
    },
    get Easing() {
      return require(_dependencyMap[58], "./Libraries/Animated/Easing").default;
    },
    get findNodeHandle() {
      return require(_dependencyMap[59], "./Libraries/ReactNative/RendererProxy").findNodeHandle;
    },
    get I18nManager() {
      return require(_dependencyMap[60], "./Libraries/ReactNative/I18nManager").default;
    },
    get Keyboard() {
      return require(_dependencyMap[61], "./Libraries/Components/Keyboard/Keyboard").default;
    },
    get LayoutAnimation() {
      return require(_dependencyMap[62], "./Libraries/LayoutAnimation/LayoutAnimation").default;
    },
    get Linking() {
      return require(_dependencyMap[63], "./Libraries/Linking/Linking").default;
    },
    get LogBox() {
      return require(_dependencyMap[64], "./Libraries/LogBox/LogBox").default;
    },
    get NativeAppEventEmitter() {
      return require(_dependencyMap[65], "./Libraries/EventEmitter/RCTNativeAppEventEmitter").default;
    },
    get NativeComponentRegistry() {
      return require(_dependencyMap[66], "./Libraries/NativeComponent/NativeComponentRegistry");
    },
    get NativeEventEmitter() {
      return require(_dependencyMap[67], "./Libraries/EventEmitter/NativeEventEmitter").default;
    },
    get NativeModules() {
      return require(_dependencyMap[68], "./Libraries/BatchedBridge/NativeModules").default;
    },
    get Networking() {
      return require(_dependencyMap[69], "./Libraries/Network/RCTNetworking").default;
    },
    get PanResponder() {
      return require(_dependencyMap[70], "./Libraries/Interaction/PanResponder").default;
    },
    get PermissionsAndroid() {
      return require(_dependencyMap[71], "./Libraries/PermissionsAndroid/PermissionsAndroid").default;
    },
    get PixelRatio() {
      return require(_dependencyMap[72], "./Libraries/Utilities/PixelRatio").default;
    },
    get Platform() {
      return require(_dependencyMap[73], "./Libraries/Utilities/Platform").default;
    },
    get PlatformColor() {
      return require(_dependencyMap[74], "./Libraries/StyleSheet/PlatformColorValueTypes").PlatformColor;
    },
    get PushNotificationIOS() {
      require(_dependencyMap[2], "./Libraries/Utilities/warnOnce").default('pushNotificationIOS-moved', 'PushNotificationIOS has been extracted from react-native core and will be removed in a future release. ' + "It can now be installed and imported from '@react-native-community/push-notification-ios' instead of 'react-native'. " + 'See https://github.com/react-native-push-notification/ios');
      return require(_dependencyMap[75], "./Libraries/PushNotificationIOS/PushNotificationIOS").default;
    },
    get processColor() {
      return require(_dependencyMap[76], "./Libraries/StyleSheet/processColor").default;
    },
    get registerCallableModule() {
      return require(_dependencyMap[77], "./Libraries/Core/registerCallableModule").default;
    },
    get requireNativeComponent() {
      return require(_dependencyMap[78], "./Libraries/ReactNative/requireNativeComponent").default;
    },
    get ReactNativeVersion() {
      return require(_dependencyMap[79], "./Libraries/Core/ReactNativeVersion").default;
    },
    get RootTagContext() {
      return require(_dependencyMap[80], "./Libraries/ReactNative/RootTag").RootTagContext;
    },
    get Settings() {
      return require(_dependencyMap[81], "./Libraries/Settings/Settings").default;
    },
    get Share() {
      return require(_dependencyMap[82], "./Libraries/Share/Share").default;
    },
    get StyleSheet() {
      return require(_dependencyMap[83], "./Libraries/StyleSheet/StyleSheet").default;
    },
    get Systrace() {
      return require(_dependencyMap[84], "./Libraries/Performance/Systrace");
    },
    get ToastAndroid() {
      return require(_dependencyMap[85], "./Libraries/Components/ToastAndroid/ToastAndroid").default;
    },
    get TurboModuleRegistry() {
      return require(_dependencyMap[86], "./Libraries/TurboModule/TurboModuleRegistry");
    },
    get UIManager() {
      return require(_dependencyMap[87], "./Libraries/ReactNative/UIManager").default;
    },
    unstable_batchedUpdates(fn, bookkeeping) {
      fn(bookkeeping);
    },
    get useAnimatedValue() {
      return require(_dependencyMap[88], "./Libraries/Animated/useAnimatedValue").default;
    },
    get useAnimatedValueXY() {
      return require(_dependencyMap[89], "./Libraries/Animated/useAnimatedValueXY").default;
    },
    get useAnimatedColor() {
      return require(_dependencyMap[90], "./Libraries/Animated/useAnimatedColor").default;
    },
    get useColorScheme() {
      return require(_dependencyMap[91], "./Libraries/Utilities/useColorScheme").default;
    },
    get usePressability() {
      return require(_dependencyMap[92], "./Libraries/Pressability/usePressability").default;
    },
    get useWindowDimensions() {
      return require(_dependencyMap[93], "./Libraries/Utilities/useWindowDimensions").default;
    },
    get UTFSequence() {
      require(_dependencyMap[2], "./Libraries/Utilities/warnOnce").default('utfsequence-deprecated', "UTFSequence has been deprecated and will be removed in a future release. Please insert Unicode escape sequences directly, e.g. `'\\ufeff'` (BOM)");
      return require(_dependencyMap[94], "./Libraries/UTFSequence").default;
    },
    get Vibration() {
      return require(_dependencyMap[95], "./Libraries/Vibration/Vibration").default;
    },
    get VirtualViewMode() {
      return require(_dependencyMap[32], "./src/private/components/virtualview/VirtualView").VirtualViewMode;
    }
  };
  Object.defineProperty(module.exports, 'Touchable', {
    configurable: true,
    get() {
      return require(_dependencyMap[96], "./Libraries/Components/Touchable/Touchable").default;
    }
  });
  if (__DEV__) {
    Object.defineProperty(module.exports, 'InteractionManager', {
      configurable: true,
      get() {
        require(_dependencyMap[97], "invariant")(false, 'InteractionManager has been removed from react-native core. ' + 'Please refactor long tasks into smaller ones, and use ' + "'requestIdleCallback' instead.");
      }
    });
  }
},2,[3,532,27,535,61,440,352,543,544,548,554,556,350,76,334,527,559,379,380,461,536,564,349,72,569,473,533,534,471,69,571,572,573,577,578,579,580,582,584,581,549,586,266,436,281,300,589,95,328,503,106,309,53,593,594,286,52,596,401,107,374,428,429,364,171,273,77,246,13,245,597,599,51,66,38,602,35,272,310,293,414,605,607,4,30,610,11,79,613,614,615,616,335,545,192,617,620,12],"node_modules/react-native/index.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  'use strict';

  var _interopRequireDefault = require(_dependencyMap[0], "@babel/runtime/helpers/interopRequireDefault");
  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.default = void 0;
  var _StyleSheet = _interopRequireDefault(require(_dependencyMap[1], "../../StyleSheet/StyleSheet"));
  var _Platform = _interopRequireDefault(require(_dependencyMap[2], "../../Utilities/Platform"));
  var _View = _interopRequireDefault(require(_dependencyMap[3], "../View/View"));
  var React = _interopRequireWildcard(require(_dependencyMap[4], "react"));
  var _jsxRuntime = require(_dependencyMap[5], "react/jsx-runtime");
  var _jsxFileName = "E:\\gravityhub\\energy_hub_app\\node_modules\\react-native\\Libraries\\Components\\ActivityIndicator\\ActivityIndicator.js";
  var cache;
  function _interopRequireWildcard(e, t) { if (!t && e && e.__esModule) return e; var r, c, a = Object.defineProperty, n = { __proto__: null, default: e }; if (Object(e) !== e) return n; if (cache || "function" != typeof WeakMap || (cache = new WeakMap()), cache) { if (cache.has(e)) return cache.get(e); cache.set(e, n); } for (c in e) "default" !== c && {}.hasOwnProperty.call(e, c) && ((r = a && Object.getOwnPropertyDescriptor(e, c)) && (r.get || r.set) ? a(n, c, r) : n[c] = e[c]); return n; }
  var PlatformActivityIndicator = "android" === 'android' ? require(_dependencyMap[6], "../ProgressBarAndroid/ProgressBarAndroid").default : require(_dependencyMap[7], "./ActivityIndicatorViewNativeComponent").default;
  var GRAY = '#999999';
  var ActivityIndicator = ({
    ref: forwardedRef,
    animating = true,
    color = "android" === 'ios' ? GRAY : null,
    hidesWhenStopped = true,
    onLayout,
    size = 'small',
    style,
    ...restProps
  }) => {
    var sizeStyle;
    var sizeProp;
    switch (size) {
      case 'small':
        sizeStyle = styles.sizeSmall;
        sizeProp = 'small';
        break;
      case 'large':
        sizeStyle = styles.sizeLarge;
        sizeProp = 'large';
        break;
      default:
        sizeStyle = {
          height: size,
          width: size
        };
        break;
    }
    var nativeProps = {
      animating,
      color,
      hidesWhenStopped,
      ...restProps,
      ref: forwardedRef,
      style: sizeStyle,
      size: sizeProp
    };
    var androidProps = {
      styleAttr: 'Normal',
      indeterminate: true
    };
    return /*#__PURE__*/(0, _jsxRuntime.jsx)(_View.default, {
      onLayout: onLayout,
      style: _StyleSheet.default.compose(styles.container, style),
      children: "android" === 'android' ? /*#__PURE__*/(0, _jsxRuntime.jsx)(PlatformActivityIndicator, {
        ...nativeProps,
        ...androidProps
      }) : /*#__PURE__*/(0, _jsxRuntime.jsx)(PlatformActivityIndicator, {
        ...nativeProps
      })
    });
  };
  ActivityIndicator.displayName = 'ActivityIndicator';
  var styles = _StyleSheet.default.create({
    container: {
      alignItems: 'center',
      justifyContent: 'center'
    },
    sizeSmall: {
      width: 20,
      height: 20
    },
    sizeLarge: {
      width: 36,
      height: 36
    }
  });
  var _default = exports.default = ActivityIndicator;
},3,[1,4,66,69,73,188,527,530],"node_modules/react-native/Libraries/Components/ActivityIndicator/ActivityIndicator.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.default = void 0;
  var _default = exports.default = require(_dependencyMap[0], "./StyleSheetExports").default;
},4,[5],"node_modules/react-native/Libraries/StyleSheet/StyleSheet.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  'use strict';

  var _interopRequireDefault = require(_dependencyMap[0], "@babel/runtime/helpers/interopRequireDefault");
  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.default = void 0;
  var _composeStyles = _interopRequireDefault(require(_dependencyMap[1], "../../src/private/styles/composeStyles"));
  var _ReactNativeStyleAttributes = _interopRequireDefault(require(_dependencyMap[2], "../Components/View/ReactNativeStyleAttributes"));
  var _flattenStyle = _interopRequireDefault(require(_dependencyMap[3], "./flattenStyle"));
  var _hairlineWidth;
  var absoluteFill = {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0
  };
  if (__DEV__) {
    Object.freeze(absoluteFill);
  }
  var _default = exports.default = {
    get hairlineWidth() {
      if (_hairlineWidth == null) {
        var PixelRatio = require(_dependencyMap[4], "../Utilities/PixelRatio").default;
        _hairlineWidth = PixelRatio.roundToNearestPixel(0.4);
        if (_hairlineWidth === 0) {
          _hairlineWidth = 1 / PixelRatio.get();
        }
      }
      return _hairlineWidth;
    },
    absoluteFill,
    compose: _composeStyles.default,
    flatten: _flattenStyle.default,
    setStyleAttributePreprocessor(property, process) {
      var value;
      if (_ReactNativeStyleAttributes.default[property] === true) {
        value = {
          process
        };
      } else if (typeof _ReactNativeStyleAttributes.default[property] === 'object') {
        value = {
          ..._ReactNativeStyleAttributes.default[property],
          process
        };
      } else {
        console.error(`${property} is not a valid style attribute`);
        return;
      }
      if (__DEV__ && typeof value.process === 'function' && typeof _ReactNativeStyleAttributes.default[property]?.process === 'function' && value.process !== _ReactNativeStyleAttributes.default[property]?.process) {
        console.warn(`Overwriting ${property} style attribute preprocessor`);
      }
      _ReactNativeStyleAttributes.default[property] = value;
    },
    create(obj) {
      if (__DEV__) {
        for (var key in obj) {
          if (obj[key]) {
            Object.freeze(obj[key]);
          }
        }
      }
      return obj;
    }
  };
},5,[1,6,7,50,51],"node_modules/react-native/Libraries/StyleSheet/StyleSheetExports.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.default = composeStyles;
  function composeStyles(style1, style2) {
    if (style1 == null) {
      return style2;
    }
    if (style2 == null) {
      return style1;
    }
    return [style1, style2];
  }
},6,null,"node_modules/react-native/src/private/styles/composeStyles.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  var _interopRequireDefault = require(_dependencyMap[0], "@babel/runtime/helpers/interopRequireDefault");
  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.transformOriginAttribute = exports.transformAttribute = exports.fontVariationSettingsAttribute = exports.fontVariantAttribute = exports.filterAttribute = exports.default = exports.colorAttribute = exports.boxShadowAttribute = exports.backgroundSizeAttribute = exports.backgroundRepeatAttribute = exports.backgroundPositionAttribute = exports.backgroundImageAttribute = exports.aspectRatioAttribute = void 0;
  var ReactNativeFeatureFlags = _interopRequireWildcard(require(_dependencyMap[1], "../../../src/private/featureflags/ReactNativeFeatureFlags"));
  var _processAspectRatio = _interopRequireDefault(require(_dependencyMap[2], "../../StyleSheet/processAspectRatio"));
  var _processBackgroundImage = _interopRequireDefault(require(_dependencyMap[3], "../../StyleSheet/processBackgroundImage"));
  var _processBackgroundPosition = _interopRequireDefault(require(_dependencyMap[4], "../../StyleSheet/processBackgroundPosition"));
  var _processBackgroundRepeat = _interopRequireDefault(require(_dependencyMap[5], "../../StyleSheet/processBackgroundRepeat"));
  var _processBackgroundSize = _interopRequireDefault(require(_dependencyMap[6], "../../StyleSheet/processBackgroundSize"));
  var _processBoxShadow = _interopRequireDefault(require(_dependencyMap[7], "../../StyleSheet/processBoxShadow"));
  var _processColor = _interopRequireDefault(require(_dependencyMap[8], "../../StyleSheet/processColor"));
  var _processFilter = _interopRequireDefault(require(_dependencyMap[9], "../../StyleSheet/processFilter"));
  var _processFontVariant = _interopRequireDefault(require(_dependencyMap[10], "../../StyleSheet/processFontVariant"));
  var _processFontVariationSettings = _interopRequireDefault(require(_dependencyMap[11], "../../StyleSheet/processFontVariationSettings"));
  var _processTransform = _interopRequireDefault(require(_dependencyMap[12], "../../StyleSheet/processTransform"));
  var _processTransformOrigin = _interopRequireDefault(require(_dependencyMap[13], "../../StyleSheet/processTransformOrigin"));
  var _sizesDiffer = _interopRequireDefault(require(_dependencyMap[14], "../../Utilities/differ/sizesDiffer"));
  var cache;
  function _interopRequireWildcard(e, t) { if (!t && e && e.__esModule) return e; var r, c, a = Object.defineProperty, n = { __proto__: null, default: e }; if (Object(e) !== e) return n; if (cache || "function" != typeof WeakMap || (cache = new WeakMap()), cache) { if (cache.has(e)) return cache.get(e); cache.set(e, n); } for (c in e) "default" !== c && {}.hasOwnProperty.call(e, c) && ((r = a && Object.getOwnPropertyDescriptor(e, c)) && (r.get || r.set) ? a(n, c, r) : n[c] = e[c]); return n; }
  var nativeCSSParsing = ReactNativeFeatureFlags.enableNativeCSSParsing();
  var colorAttribute = exports.colorAttribute = nativeCSSParsing ? true : {
    process: _processColor.default
  };
  var filterAttribute = exports.filterAttribute = nativeCSSParsing ? true : {
    process: _processFilter.default
  };
  var boxShadowAttribute = exports.boxShadowAttribute = nativeCSSParsing ? true : {
    process: _processBoxShadow.default
  };
  var backgroundImageAttribute = exports.backgroundImageAttribute = nativeCSSParsing ? true : {
    process: _processBackgroundImage.default
  };
  var backgroundSizeAttribute = exports.backgroundSizeAttribute = nativeCSSParsing ? true : {
    process: _processBackgroundSize.default
  };
  var backgroundPositionAttribute = exports.backgroundPositionAttribute = nativeCSSParsing ? true : {
    process: _processBackgroundPosition.default
  };
  var backgroundRepeatAttribute = exports.backgroundRepeatAttribute = nativeCSSParsing ? true : {
    process: _processBackgroundRepeat.default
  };
  var transformAttribute = exports.transformAttribute = nativeCSSParsing ? true : {
    process: _processTransform.default
  };
  var transformOriginAttribute = exports.transformOriginAttribute = nativeCSSParsing ? true : {
    process: _processTransformOrigin.default
  };
  var fontVariantAttribute = exports.fontVariantAttribute = nativeCSSParsing ? true : {
    process: _processFontVariant.default
  };
  var fontVariationSettingsAttribute = exports.fontVariationSettingsAttribute = {
    process: _processFontVariationSettings.default
  };
  var aspectRatioAttribute = exports.aspectRatioAttribute = nativeCSSParsing ? true : {
    process: _processAspectRatio.default
  };
  var ReactNativeStyleAttributes = {
    alignContent: true,
    alignItems: true,
    alignSelf: true,
    aspectRatio: aspectRatioAttribute,
    borderBottomWidth: true,
    borderEndWidth: true,
    borderLeftWidth: true,
    borderRightWidth: true,
    borderStartWidth: true,
    borderTopWidth: true,
    boxSizing: true,
    columnGap: true,
    borderWidth: true,
    bottom: true,
    direction: true,
    display: true,
    end: true,
    flex: true,
    flexBasis: true,
    flexDirection: true,
    flexGrow: true,
    flexShrink: true,
    flexWrap: true,
    gap: true,
    height: true,
    inset: true,
    insetBlock: true,
    insetBlockEnd: true,
    insetBlockStart: true,
    insetInline: true,
    insetInlineEnd: true,
    insetInlineStart: true,
    justifyContent: true,
    left: true,
    margin: true,
    marginBlock: true,
    marginBlockEnd: true,
    marginBlockStart: true,
    marginBottom: true,
    marginEnd: true,
    marginHorizontal: true,
    marginInline: true,
    marginInlineEnd: true,
    marginInlineStart: true,
    marginLeft: true,
    marginRight: true,
    marginStart: true,
    marginTop: true,
    marginVertical: true,
    maxHeight: true,
    maxWidth: true,
    minHeight: true,
    minWidth: true,
    overflow: true,
    padding: true,
    paddingBlock: true,
    paddingBlockEnd: true,
    paddingBlockStart: true,
    paddingBottom: true,
    paddingEnd: true,
    paddingHorizontal: true,
    paddingInline: true,
    paddingInlineEnd: true,
    paddingInlineStart: true,
    paddingLeft: true,
    paddingRight: true,
    paddingStart: true,
    paddingTop: true,
    paddingVertical: true,
    position: true,
    right: true,
    rowGap: true,
    start: true,
    top: true,
    width: true,
    zIndex: true,
    elevation: true,
    shadowColor: colorAttribute,
    shadowOffset: {
      diff: _sizesDiffer.default
    },
    shadowOpacity: true,
    shadowRadius: true,
    transform: transformAttribute,
    transformOrigin: transformOriginAttribute,
    filter: filterAttribute,
    mixBlendMode: true,
    isolation: true,
    boxShadow: boxShadowAttribute,
    backgroundImage: backgroundImageAttribute,
    experimental_backgroundImage: backgroundImageAttribute,
    backgroundSize: backgroundSizeAttribute,
    experimental_backgroundSize: backgroundSizeAttribute,
    backgroundPosition: backgroundPositionAttribute,
    experimental_backgroundPosition: backgroundPositionAttribute,
    backgroundRepeat: backgroundRepeatAttribute,
    experimental_backgroundRepeat: backgroundRepeatAttribute,
    backfaceVisibility: true,
    backgroundColor: colorAttribute,
    borderBlockColor: colorAttribute,
    borderBlockEndColor: colorAttribute,
    borderBlockStartColor: colorAttribute,
    borderBottomColor: colorAttribute,
    borderBottomEndRadius: true,
    borderBottomLeftRadius: true,
    borderBottomRightRadius: true,
    borderBottomStartRadius: true,
    borderColor: colorAttribute,
    borderCurve: true,
    borderEndColor: colorAttribute,
    borderEndEndRadius: true,
    borderEndStartRadius: true,
    borderLeftColor: colorAttribute,
    borderRadius: true,
    borderRightColor: colorAttribute,
    borderStartColor: colorAttribute,
    borderStartEndRadius: true,
    borderStartStartRadius: true,
    borderStyle: true,
    borderTopColor: colorAttribute,
    borderTopEndRadius: true,
    borderTopLeftRadius: true,
    borderTopRightRadius: true,
    borderTopStartRadius: true,
    cursor: true,
    opacity: true,
    outlineColor: colorAttribute,
    outlineOffset: true,
    outlineStyle: true,
    outlineWidth: true,
    pointerEvents: true,
    color: colorAttribute,
    fontFamily: true,
    fontSize: true,
    fontStyle: true,
    fontVariant: fontVariantAttribute,
    fontVariationSettings: fontVariationSettingsAttribute,
    fontWeight: true,
    includeFontPadding: true,
    letterSpacing: true,
    lineHeight: true,
    textAlign: true,
    textAlignVertical: true,
    textDecorationColor: colorAttribute,
    textDecorationLine: true,
    textDecorationStyle: true,
    textShadowColor: colorAttribute,
    textShadowOffset: true,
    textShadowRadius: true,
    textTransform: true,
    userSelect: true,
    verticalAlign: true,
    writingDirection: true,
    overlayColor: colorAttribute,
    resizeMode: true,
    tintColor: colorAttribute,
    objectFit: true
  };
  var _default = exports.default = ReactNativeStyleAttributes;
},7,[1,8,33,34,40,41,42,43,35,44,45,46,47,48,49],"node_modules/react-native/Libraries/Components/View/ReactNativeStyleAttributes.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.viewCullingOutsetRatio = exports.useTurboModuleInterop = exports.useTraitHiddenOnAndroid = exports.useSharedAnimatedBackend = exports.useNestedScrollViewAndroid = exports.useNativeViewConfigsInBridgelessMode = exports.useFabricInterop = exports.useAlwaysAvailableJSErrorHandling = exports.updateRuntimeShadowNodeReferencesOnCommitThread = exports.updateRuntimeShadowNodeReferencesOnCommit = exports.traceTurboModulePromiseRejectionsOnAndroid = exports.syncAndroidClipBoundsWithOverflow = exports.skipActivityIdentityAssertionOnHostPause = exports.shouldUseSetNativePropsInFabric = exports.shouldUseRemoveClippedSubviewsAsDefaultOnIOS = exports.shouldUseAnimatedObjectForTransform = exports.shouldTriggerResponderTransferOnScrollAndroid = exports.shouldPressibilityUseW3CPointerEventsForHover = exports.redBoxV2IOS = exports.redBoxV2Android = exports.preventShadowTreeCommitExhaustion = exports.preparedTextCacheSize = exports.perfMonitorV2Enabled = exports.perfIssuesEnabled = exports.overrideBySynchronousMountPropsAtMountingAndroid = exports.override = exports.optimizedAnimatedPropUpdates = exports.jsOnlyTestFlag = exports.isLayoutAnimationEnabled = exports.fuseboxWebSocketEventsEnabled = exports.fuseboxScreenshotCaptureEnabled = exports.fuseboxFrameRecordingEnabled = exports.fuseboxEnabledRelease = exports.fuseboxAssertSingleHostState = exports.fixYogaFlexBasisFitContentInMainAxis = exports.fixVirtualizeListCollapseWindowSize = exports.fixMappingOfEventPrioritiesBetweenFabricAndReact = exports.fixDifferentiatorParentTagForUnflattenCase = exports.externalElementInspectionEnabled = exports.enableVirtualViewContainerStateExperimental = exports.enableViewRecyclingForView = exports.enableViewRecyclingForText = exports.enableViewRecyclingForScrollView = exports.enableViewRecyclingForImage = exports.enableViewRecycling = exports.enableViewCulling = exports.enableSwiftUIBasedFilters = exports.enableResizeObserverByDefault = exports.enablePropsUpdateReconciliationAndroid = exports.enablePreparedTextLayout = exports.enableNativeEventTargetEventDispatching = exports.enableNativeCSSParsing = exports.enableMutationObserverByDefault = exports.enableMountingCoordinatorPullModelAndroid = exports.enableModuleArgumentNSNullConversionIOS = exports.enableLayoutAnimationsOnIOS = exports.enableLayoutAnimationsOnAndroid = exports.enableKeyEvents = exports.enableIntersectionObserverByDefault = exports.enableInteropViewManagerClassLookUpOptimizationIOS = exports.enableImperativeFocus = exports.enableImperativeEvents_DEPRECATED = exports.enableImperativeEvents = exports.enableImmediateUpdateModeForContentOffsetChanges = exports.enableImageTransparentTintColor = exports.enableImagePrefetchingAndroid = exports.enableIOSViewClipToPaddingBox = exports.enableIOSTextBaselineOffsetPerLine = exports.enableIOSCompressedTextFrameAdjustment = exports.enableFontScaleChangesUpdatingLayout = exports.enableFlexboxAutoMinSizeInStrictMode = exports.enableFabricLogs = exports.enableFabricCommitBranching = exports.enableExclusivePropsUpdateAndroid = exports.enableEagerRootViewAttachment = exports.enableDoubleMeasurementFixAndroid = exports.enableDestroyShadowTreeRevisionAsync = exports.enableCustomFocusSearchOnClippedElementsAndroid = exports.enableCppPropsIteratorSetter = exports.enableBufferedCallInvoker = exports.enableBridgelessArchitecture = exports.enableAndroidTextMeasurementOptimizations = exports.enableAccumulatedUpdatesInRawPropsAndroid = exports.enableAccessibilityOrder = exports.disableViewPreallocationAndroid = exports.disableTextLayoutManagerCacheAndroid = exports.disableSubviewClippingAndroid = exports.disableMountItemReorderingAndroid = exports.disableImageViewPreallocationAndroid = exports.disableEarlyViewCommandExecution = exports.deferFlatListFocusChangeRenderUpdate = exports.defaultTextToOverflowHidden = exports.cxxNativeAnimatedEnabled = exports.commonTestFlagWithoutNativeImplementation = exports.commonTestFlag = exports.cdpInteractionMetricsEnabled = exports.animatedShouldSyncValueBeforeStartCallback = exports.animatedKeepListenersOnDetach = exports.animatedForceNativeDriver = exports.animatedDeferStartOfTimingAnimations = void 0;
  exports.virtualViewPrerenderRatio = exports.viewTransitionUseHardwareBitmapAndroid = exports.viewTransitionEnabled = void 0;
  var jsOnlyTestFlag = exports.jsOnlyTestFlag = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createJavaScriptFlagGetter)('jsOnlyTestFlag', false);
  var animatedDeferStartOfTimingAnimations = exports.animatedDeferStartOfTimingAnimations = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createJavaScriptFlagGetter)('animatedDeferStartOfTimingAnimations', false);
  var animatedForceNativeDriver = exports.animatedForceNativeDriver = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createJavaScriptFlagGetter)('animatedForceNativeDriver', false);
  var animatedKeepListenersOnDetach = exports.animatedKeepListenersOnDetach = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createJavaScriptFlagGetter)('animatedKeepListenersOnDetach', true);
  var animatedShouldSyncValueBeforeStartCallback = exports.animatedShouldSyncValueBeforeStartCallback = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createJavaScriptFlagGetter)('animatedShouldSyncValueBeforeStartCallback', true);
  var deferFlatListFocusChangeRenderUpdate = exports.deferFlatListFocusChangeRenderUpdate = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createJavaScriptFlagGetter)('deferFlatListFocusChangeRenderUpdate', false);
  var enableImperativeEvents_DEPRECATED = exports.enableImperativeEvents_DEPRECATED = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createJavaScriptFlagGetter)('enableImperativeEvents_DEPRECATED', false);
  var enableNativeEventTargetEventDispatching = exports.enableNativeEventTargetEventDispatching = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createJavaScriptFlagGetter)('enableNativeEventTargetEventDispatching', true);
  var externalElementInspectionEnabled = exports.externalElementInspectionEnabled = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createJavaScriptFlagGetter)('externalElementInspectionEnabled', true);
  var fixVirtualizeListCollapseWindowSize = exports.fixVirtualizeListCollapseWindowSize = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createJavaScriptFlagGetter)('fixVirtualizeListCollapseWindowSize', false);
  var isLayoutAnimationEnabled = exports.isLayoutAnimationEnabled = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createJavaScriptFlagGetter)('isLayoutAnimationEnabled', true);
  var shouldUseAnimatedObjectForTransform = exports.shouldUseAnimatedObjectForTransform = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createJavaScriptFlagGetter)('shouldUseAnimatedObjectForTransform', false);
  var shouldUseRemoveClippedSubviewsAsDefaultOnIOS = exports.shouldUseRemoveClippedSubviewsAsDefaultOnIOS = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createJavaScriptFlagGetter)('shouldUseRemoveClippedSubviewsAsDefaultOnIOS', false);
  var shouldUseSetNativePropsInFabric = exports.shouldUseSetNativePropsInFabric = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createJavaScriptFlagGetter)('shouldUseSetNativePropsInFabric', true);
  var commonTestFlag = exports.commonTestFlag = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('commonTestFlag', false);
  var commonTestFlagWithoutNativeImplementation = exports.commonTestFlagWithoutNativeImplementation = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('commonTestFlagWithoutNativeImplementation', false);
  var cdpInteractionMetricsEnabled = exports.cdpInteractionMetricsEnabled = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('cdpInteractionMetricsEnabled', false);
  var cxxNativeAnimatedEnabled = exports.cxxNativeAnimatedEnabled = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('cxxNativeAnimatedEnabled', false);
  var defaultTextToOverflowHidden = exports.defaultTextToOverflowHidden = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('defaultTextToOverflowHidden', true);
  var disableEarlyViewCommandExecution = exports.disableEarlyViewCommandExecution = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('disableEarlyViewCommandExecution', false);
  var disableImageViewPreallocationAndroid = exports.disableImageViewPreallocationAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('disableImageViewPreallocationAndroid', false);
  var disableMountItemReorderingAndroid = exports.disableMountItemReorderingAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('disableMountItemReorderingAndroid', false);
  var disableSubviewClippingAndroid = exports.disableSubviewClippingAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('disableSubviewClippingAndroid', false);
  var disableTextLayoutManagerCacheAndroid = exports.disableTextLayoutManagerCacheAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('disableTextLayoutManagerCacheAndroid', false);
  var disableViewPreallocationAndroid = exports.disableViewPreallocationAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('disableViewPreallocationAndroid', false);
  var enableAccessibilityOrder = exports.enableAccessibilityOrder = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableAccessibilityOrder', false);
  var enableAccumulatedUpdatesInRawPropsAndroid = exports.enableAccumulatedUpdatesInRawPropsAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableAccumulatedUpdatesInRawPropsAndroid', false);
  var enableAndroidTextMeasurementOptimizations = exports.enableAndroidTextMeasurementOptimizations = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableAndroidTextMeasurementOptimizations', false);
  var enableBridgelessArchitecture = exports.enableBridgelessArchitecture = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableBridgelessArchitecture', true);
  var enableBufferedCallInvoker = exports.enableBufferedCallInvoker = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableBufferedCallInvoker', true);
  var enableCppPropsIteratorSetter = exports.enableCppPropsIteratorSetter = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableCppPropsIteratorSetter', false);
  var enableCustomFocusSearchOnClippedElementsAndroid = exports.enableCustomFocusSearchOnClippedElementsAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableCustomFocusSearchOnClippedElementsAndroid', true);
  var enableDestroyShadowTreeRevisionAsync = exports.enableDestroyShadowTreeRevisionAsync = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableDestroyShadowTreeRevisionAsync', false);
  var enableDoubleMeasurementFixAndroid = exports.enableDoubleMeasurementFixAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableDoubleMeasurementFixAndroid', false);
  var enableEagerRootViewAttachment = exports.enableEagerRootViewAttachment = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableEagerRootViewAttachment', false);
  var enableExclusivePropsUpdateAndroid = exports.enableExclusivePropsUpdateAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableExclusivePropsUpdateAndroid', false);
  var enableFabricCommitBranching = exports.enableFabricCommitBranching = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableFabricCommitBranching', false);
  var enableFabricLogs = exports.enableFabricLogs = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableFabricLogs', false);
  var enableFlexboxAutoMinSizeInStrictMode = exports.enableFlexboxAutoMinSizeInStrictMode = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableFlexboxAutoMinSizeInStrictMode', false);
  var enableFontScaleChangesUpdatingLayout = exports.enableFontScaleChangesUpdatingLayout = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableFontScaleChangesUpdatingLayout', true);
  var enableIOSCompressedTextFrameAdjustment = exports.enableIOSCompressedTextFrameAdjustment = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableIOSCompressedTextFrameAdjustment', false);
  var enableIOSTextBaselineOffsetPerLine = exports.enableIOSTextBaselineOffsetPerLine = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableIOSTextBaselineOffsetPerLine', false);
  var enableIOSViewClipToPaddingBox = exports.enableIOSViewClipToPaddingBox = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableIOSViewClipToPaddingBox', false);
  var enableImagePrefetchingAndroid = exports.enableImagePrefetchingAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableImagePrefetchingAndroid', false);
  var enableImageTransparentTintColor = exports.enableImageTransparentTintColor = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableImageTransparentTintColor', false);
  var enableImmediateUpdateModeForContentOffsetChanges = exports.enableImmediateUpdateModeForContentOffsetChanges = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableImmediateUpdateModeForContentOffsetChanges', false);
  var enableImperativeEvents = exports.enableImperativeEvents = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableImperativeEvents', false);
  var enableImperativeFocus = exports.enableImperativeFocus = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableImperativeFocus', false);
  var enableInteropViewManagerClassLookUpOptimizationIOS = exports.enableInteropViewManagerClassLookUpOptimizationIOS = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableInteropViewManagerClassLookUpOptimizationIOS', false);
  var enableIntersectionObserverByDefault = exports.enableIntersectionObserverByDefault = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableIntersectionObserverByDefault', false);
  var enableKeyEvents = exports.enableKeyEvents = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableKeyEvents', false);
  var enableLayoutAnimationsOnAndroid = exports.enableLayoutAnimationsOnAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableLayoutAnimationsOnAndroid', false);
  var enableLayoutAnimationsOnIOS = exports.enableLayoutAnimationsOnIOS = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableLayoutAnimationsOnIOS', true);
  var enableModuleArgumentNSNullConversionIOS = exports.enableModuleArgumentNSNullConversionIOS = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableModuleArgumentNSNullConversionIOS', false);
  var enableMountingCoordinatorPullModelAndroid = exports.enableMountingCoordinatorPullModelAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableMountingCoordinatorPullModelAndroid', false);
  var enableMutationObserverByDefault = exports.enableMutationObserverByDefault = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableMutationObserverByDefault', false);
  var enableNativeCSSParsing = exports.enableNativeCSSParsing = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableNativeCSSParsing', false);
  var enablePreparedTextLayout = exports.enablePreparedTextLayout = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enablePreparedTextLayout', false);
  var enablePropsUpdateReconciliationAndroid = exports.enablePropsUpdateReconciliationAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enablePropsUpdateReconciliationAndroid', false);
  var enableResizeObserverByDefault = exports.enableResizeObserverByDefault = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableResizeObserverByDefault', false);
  var enableSwiftUIBasedFilters = exports.enableSwiftUIBasedFilters = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableSwiftUIBasedFilters', false);
  var enableViewCulling = exports.enableViewCulling = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableViewCulling', false);
  var enableViewRecycling = exports.enableViewRecycling = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableViewRecycling', false);
  var enableViewRecyclingForImage = exports.enableViewRecyclingForImage = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableViewRecyclingForImage', true);
  var enableViewRecyclingForScrollView = exports.enableViewRecyclingForScrollView = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableViewRecyclingForScrollView', false);
  var enableViewRecyclingForText = exports.enableViewRecyclingForText = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableViewRecyclingForText', true);
  var enableViewRecyclingForView = exports.enableViewRecyclingForView = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableViewRecyclingForView', true);
  var enableVirtualViewContainerStateExperimental = exports.enableVirtualViewContainerStateExperimental = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('enableVirtualViewContainerStateExperimental', false);
  var fixDifferentiatorParentTagForUnflattenCase = exports.fixDifferentiatorParentTagForUnflattenCase = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('fixDifferentiatorParentTagForUnflattenCase', true);
  var fixMappingOfEventPrioritiesBetweenFabricAndReact = exports.fixMappingOfEventPrioritiesBetweenFabricAndReact = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('fixMappingOfEventPrioritiesBetweenFabricAndReact', false);
  var fixYogaFlexBasisFitContentInMainAxis = exports.fixYogaFlexBasisFitContentInMainAxis = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('fixYogaFlexBasisFitContentInMainAxis', false);
  var fuseboxAssertSingleHostState = exports.fuseboxAssertSingleHostState = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('fuseboxAssertSingleHostState', true);
  var fuseboxEnabledRelease = exports.fuseboxEnabledRelease = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('fuseboxEnabledRelease', false);
  var fuseboxFrameRecordingEnabled = exports.fuseboxFrameRecordingEnabled = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('fuseboxFrameRecordingEnabled', false);
  var fuseboxScreenshotCaptureEnabled = exports.fuseboxScreenshotCaptureEnabled = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('fuseboxScreenshotCaptureEnabled', true);
  var fuseboxWebSocketEventsEnabled = exports.fuseboxWebSocketEventsEnabled = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('fuseboxWebSocketEventsEnabled', false);
  var optimizedAnimatedPropUpdates = exports.optimizedAnimatedPropUpdates = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('optimizedAnimatedPropUpdates', false);
  var overrideBySynchronousMountPropsAtMountingAndroid = exports.overrideBySynchronousMountPropsAtMountingAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('overrideBySynchronousMountPropsAtMountingAndroid', true);
  var perfIssuesEnabled = exports.perfIssuesEnabled = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('perfIssuesEnabled', false);
  var perfMonitorV2Enabled = exports.perfMonitorV2Enabled = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('perfMonitorV2Enabled', false);
  var preparedTextCacheSize = exports.preparedTextCacheSize = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('preparedTextCacheSize', 200);
  var preventShadowTreeCommitExhaustion = exports.preventShadowTreeCommitExhaustion = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('preventShadowTreeCommitExhaustion', false);
  var redBoxV2Android = exports.redBoxV2Android = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('redBoxV2Android', false);
  var redBoxV2IOS = exports.redBoxV2IOS = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('redBoxV2IOS', false);
  var shouldPressibilityUseW3CPointerEventsForHover = exports.shouldPressibilityUseW3CPointerEventsForHover = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('shouldPressibilityUseW3CPointerEventsForHover', false);
  var shouldTriggerResponderTransferOnScrollAndroid = exports.shouldTriggerResponderTransferOnScrollAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('shouldTriggerResponderTransferOnScrollAndroid', false);
  var skipActivityIdentityAssertionOnHostPause = exports.skipActivityIdentityAssertionOnHostPause = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('skipActivityIdentityAssertionOnHostPause', false);
  var syncAndroidClipBoundsWithOverflow = exports.syncAndroidClipBoundsWithOverflow = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('syncAndroidClipBoundsWithOverflow', false);
  var traceTurboModulePromiseRejectionsOnAndroid = exports.traceTurboModulePromiseRejectionsOnAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('traceTurboModulePromiseRejectionsOnAndroid', false);
  var updateRuntimeShadowNodeReferencesOnCommit = exports.updateRuntimeShadowNodeReferencesOnCommit = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('updateRuntimeShadowNodeReferencesOnCommit', false);
  var updateRuntimeShadowNodeReferencesOnCommitThread = exports.updateRuntimeShadowNodeReferencesOnCommitThread = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('updateRuntimeShadowNodeReferencesOnCommitThread', false);
  var useAlwaysAvailableJSErrorHandling = exports.useAlwaysAvailableJSErrorHandling = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('useAlwaysAvailableJSErrorHandling', false);
  var useFabricInterop = exports.useFabricInterop = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('useFabricInterop', true);
  var useNativeViewConfigsInBridgelessMode = exports.useNativeViewConfigsInBridgelessMode = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('useNativeViewConfigsInBridgelessMode', false);
  var useNestedScrollViewAndroid = exports.useNestedScrollViewAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('useNestedScrollViewAndroid', false);
  var useSharedAnimatedBackend = exports.useSharedAnimatedBackend = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('useSharedAnimatedBackend', false);
  var useTraitHiddenOnAndroid = exports.useTraitHiddenOnAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('useTraitHiddenOnAndroid', false);
  var useTurboModuleInterop = exports.useTurboModuleInterop = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('useTurboModuleInterop', false);
  var viewCullingOutsetRatio = exports.viewCullingOutsetRatio = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('viewCullingOutsetRatio', 0);
  var viewTransitionEnabled = exports.viewTransitionEnabled = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('viewTransitionEnabled', false);
  var viewTransitionUseHardwareBitmapAndroid = exports.viewTransitionUseHardwareBitmapAndroid = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('viewTransitionUseHardwareBitmapAndroid', false);
  var virtualViewPrerenderRatio = exports.virtualViewPrerenderRatio = (0, require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").createNativeFlagGetter)('virtualViewPrerenderRatio', 5);
  var override = exports.override = require(_dependencyMap[0], "./ReactNativeFeatureFlagsBase").setOverrides;
},8,[9],"node_modules/react-native/src/private/featureflags/ReactNativeFeatureFlags.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  var _interopRequireDefault = require(_dependencyMap[0], "@babel/runtime/helpers/interopRequireDefault");
  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.createJavaScriptFlagGetter = createJavaScriptFlagGetter;
  exports.createNativeFlagGetter = createNativeFlagGetter;
  exports.dangerouslyResetForTesting = dangerouslyResetForTesting;
  exports.getOverrides = getOverrides;
  exports.setOverrides = setOverrides;
  var _NativeReactNativeFeatureFlags = _interopRequireDefault(require(_dependencyMap[1], "./specs/NativeReactNativeFeatureFlags"));
  var accessedFeatureFlags = new Set();
  var overrides;
  var clearCachedValuesFns = [];
  function createGetter(configName, customValueGetter, defaultValue) {
    var cachedValue;
    if (__DEV__) {
      clearCachedValuesFns.push(() => {
        cachedValue = undefined;
      });
    }
    return () => {
      if (cachedValue == null) {
        cachedValue = customValueGetter() ?? defaultValue;
      }
      return cachedValue;
    };
  }
  function createJavaScriptFlagGetter(configName, defaultValue) {
    return createGetter(configName, () => {
      accessedFeatureFlags.add(configName);
      return overrides?.[configName]?.();
    }, defaultValue);
  }
  function createNativeFlagGetter(configName, defaultValue, skipUnavailableNativeModuleError = false) {
    return createGetter(configName, () => {
      maybeLogUnavailableNativeModuleError(configName);
      return _NativeReactNativeFeatureFlags.default?.[configName]?.();
    }, defaultValue);
  }
  function getOverrides() {
    return overrides;
  }
  function setOverrides(newOverrides) {
    if (overrides != null) {
      throw new Error('Feature flags cannot be overridden more than once');
    }
    if (accessedFeatureFlags.size > 0) {
      var accessedFeatureFlagsStr = Array.from(accessedFeatureFlags).join(', ');
      throw new Error(`Feature flags were accessed before being overridden: ${accessedFeatureFlagsStr}`);
    }
    overrides = newOverrides;
  }
  var reportedConfigNames = new Set();
  var hasTurboModules = global.RN$Bridgeless === true || global.__turboModuleProxy != null;
  function maybeLogUnavailableNativeModuleError(configName) {
    if (!_NativeReactNativeFeatureFlags.default && process.env.NODE_ENV !== 'test' && !reportedConfigNames.has(configName) && hasTurboModules) {
      reportedConfigNames.add(configName);
      console.error(`Could not access feature flag '${configName}' because native module method was not available`);
    }
  }
  function dangerouslyResetForTesting() {
    if (__DEV__) {
      overrides = null;
      accessedFeatureFlags.clear();
      reportedConfigNames.clear();
      clearCachedValuesFns.forEach(fn => fn());
    }
  }
},9,[1,10],"node_modules/react-native/src/private/featureflags/ReactNativeFeatureFlagsBase.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.default = void 0;
  var TurboModuleRegistry = _interopRequireWildcard(require(_dependencyMap[0], "../../../../Libraries/TurboModule/TurboModuleRegistry"));
  var cache;
  function _interopRequireWildcard(e, t) { if (!t && e && e.__esModule) return e; var r, c, a = Object.defineProperty, n = { __proto__: null, default: e }; if (Object(e) !== e) return n; if (cache || "function" != typeof WeakMap || (cache = new WeakMap()), cache) { if (cache.has(e)) return cache.get(e); cache.set(e, n); } for (c in e) "default" !== c && {}.hasOwnProperty.call(e, c) && ((r = a && Object.getOwnPropertyDescriptor(e, c)) && (r.get || r.set) ? a(n, c, r) : n[c] = e[c]); return n; }
  var NativeReactNativeFeatureFlags = TurboModuleRegistry.get('NativeReactNativeFeatureFlagsCxx');
  var _default = exports.default = NativeReactNativeFeatureFlags;
},10,[11],"node_modules/react-native/src/private/featureflags/specs/NativeReactNativeFeatureFlags.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  var _interopRequireDefault = require(_dependencyMap[0], "@babel/runtime/helpers/interopRequireDefault");
  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.get = get;
  exports.getEnforcing = getEnforcing;
  var _invariant = _interopRequireDefault(require(_dependencyMap[1], "invariant"));
  var turboModuleProxy = global.__turboModuleProxy;
  function requireModule(name) {
    if (turboModuleProxy != null) {
      var module = turboModuleProxy(name);
      if (module != null) {
        return module;
      }
    }
    var legacyModule = require(_dependencyMap[2], "../BatchedBridge/NativeModules").default[name];
    if (legacyModule != null) {
      return legacyModule;
    }
    return null;
  }
  function get(name) {
    return requireModule(name);
  }
  function getEnforcing(name) {
    var module = requireModule(name);
    (0, _invariant.default)(module != null, `TurboModuleRegistry.getEnforcing(...): '${name}' could not be found. ` + 'Verify that a module by this name is registered in the native binary.');
    return module;
  }
},11,[1,12,13],"node_modules/react-native/Libraries/TurboModule/TurboModuleRegistry.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  /**
   * Copyright (c) 2013-present, Facebook, Inc.
   *
   * This source code is licensed under the MIT license found in the
   * LICENSE file in the root directory of this source tree.
   */

  'use strict';

  /**
   * Use invariant() to assert state which your program assumes to be true.
   *
   * Provide sprintf-style format (only %s is supported) and arguments
   * to provide information about what broke and what you were
   * expecting.
   *
   * The invariant message will be stripped in production, but the invariant
   * will remain to ensure logic does not differ in production.
   */
  var invariant = function (condition, format, a, b, c, d, e, f) {
    if (process.env.NODE_ENV !== 'production') {
      if (format === undefined) {
        throw new Error('invariant requires an error message argument');
      }
    }
    if (!condition) {
      var error;
      if (format === undefined) {
        error = new Error('Minified exception occurred; use the non-minified dev environment ' + 'for the full error message and additional helpful warnings.');
      } else {
        var args = [a, b, c, d, e, f];
        var argIndex = 0;
        error = new Error(format.replace(/%s/g, function () {
          return args[argIndex++];
        }));
        error.name = 'Invariant Violation';
      }
      error.framesToPop = 1; // we don't care about invariant's own frame
      throw error;
    }
  };
  module.exports = invariant;
},12,null,"node_modules/invariant/browser.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  'use strict';

  var _interopRequireDefault = require(_dependencyMap[0], "@babel/runtime/helpers/interopRequireDefault");
  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.default = void 0;
  var _slicedToArray2 = _interopRequireDefault(require(_dependencyMap[1], "@babel/runtime/helpers/slicedToArray"));
  function genModule(config, moduleID) {
    if (!config) {
      return null;
    }
    var _config = (0, _slicedToArray2.default)(config, 5),
      moduleName = _config[0],
      constants = _config[1],
      methods = _config[2],
      promiseMethods = _config[3],
      syncMethods = _config[4];
    require(_dependencyMap[2], "invariant")(!moduleName.startsWith('RCT') && !moduleName.startsWith('RK'), "Module name prefixes should've been stripped by the native side " + "but wasn't for " + moduleName);
    if (!constants && !methods) {
      return {
        name: moduleName
      };
    }
    var module = {};
    methods && methods.forEach((methodName, methodID) => {
      var isPromise = promiseMethods && arrayContains(promiseMethods, methodID) || false;
      var isSync = syncMethods && arrayContains(syncMethods, methodID) || false;
      require(_dependencyMap[2], "invariant")(!isPromise || !isSync, 'Cannot have a method that is both async and a sync hook');
      var methodType = isPromise ? 'promise' : isSync ? 'sync' : 'async';
      module[methodName] = genMethod(moduleID, methodID, methodType);
    });
    Object.assign(module, constants);
    if (module.getConstants == null) {
      module.getConstants = () => constants || Object.freeze({});
    } else {
      console.warn(`Unable to define method 'getConstants()' on NativeModule '${moduleName}'. NativeModule '${moduleName}' already has a constant or method called 'getConstants'. Please remove it.`);
    }
    if (__DEV__) {
      require(_dependencyMap[3], "./BatchedBridge").default.createDebugLookup(moduleID, moduleName, methods);
    }
    return {
      name: moduleName,
      module
    };
  }
  global.__fbGenNativeModule = genModule;
  function loadModule(name, moduleID) {
    require(_dependencyMap[2], "invariant")(global.nativeRequireModuleConfig, "Can't lazily create module without nativeRequireModuleConfig");
    var config = global.nativeRequireModuleConfig(name);
    var info = genModule(config, moduleID);
    return info && info.module;
  }
  function genMethod(moduleID, methodID, type) {
    var fn = null;
    if (type === 'promise') {
      fn = function promiseMethodWrapper(...args) {
        var enqueueingFrameError = new Error();
        return new Promise((resolve, reject) => {
          require(_dependencyMap[3], "./BatchedBridge").default.enqueueNativeCall(moduleID, methodID, args, data => resolve(data), errorData => reject(updateErrorWithErrorData(errorData, enqueueingFrameError)));
        });
      };
    } else {
      fn = function nonPromiseMethodWrapper(...args) {
        var lastArg = args.length > 0 ? args[args.length - 1] : null;
        var secondLastArg = args.length > 1 ? args[args.length - 2] : null;
        var hasSuccessCallback = typeof lastArg === 'function';
        var hasErrorCallback = typeof secondLastArg === 'function';
        hasErrorCallback && require(_dependencyMap[2], "invariant")(hasSuccessCallback, 'Cannot have a non-function arg after a function arg.');
        var onSuccess = hasSuccessCallback ? lastArg : null;
        var onFail = hasErrorCallback ? secondLastArg : null;
        var callbackCount = hasSuccessCallback + hasErrorCallback;
        var newArgs = args.slice(0, args.length - callbackCount);
        if (type === 'sync') {
          return require(_dependencyMap[3], "./BatchedBridge").default.callNativeSyncHook(moduleID, methodID, newArgs, onFail, onSuccess);
        } else {
          require(_dependencyMap[3], "./BatchedBridge").default.enqueueNativeCall(moduleID, methodID, newArgs, onFail, onSuccess);
        }
      };
    }
    fn.type = type;
    return fn;
  }
  function arrayContains(array, value) {
    return array.indexOf(value) !== -1;
  }
  function updateErrorWithErrorData(errorData, error) {
    return Object.assign(error, errorData || {});
  }
  var NativeModules = {};
  if (global.nativeModuleProxy) {
    NativeModules = global.nativeModuleProxy;
  } else {
    var bridgeConfig = global.__fbBatchedBridgeConfig;
    require(_dependencyMap[2], "invariant")(bridgeConfig, '__fbBatchedBridgeConfig is not set, cannot invoke native modules');
    var defineLazyObjectProperty = require(_dependencyMap[4], "../Utilities/defineLazyObjectProperty").default;
    (bridgeConfig.remoteModuleConfig || []).forEach((config, moduleID) => {
      var info = genModule(config, moduleID);
      if (!info) {
        return;
      }
      if (info.module) {
        NativeModules[info.name] = info.module;
      } else {
        defineLazyObjectProperty(NativeModules, info.name, {
          get: () => loadModule(info.name, moduleID)
        });
      }
    });
  }
  var _default = exports.default = NativeModules;
},13,[1,14,12,20,32],"node_modules/react-native/Libraries/BatchedBridge/NativeModules.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  function _slicedToArray(r, e) {
    return require(_dependencyMap[0], "./arrayWithHoles.js")(r) || require(_dependencyMap[1], "./iterableToArrayLimit.js")(r, e) || require(_dependencyMap[2], "./unsupportedIterableToArray.js")(r, e) || require(_dependencyMap[3], "./nonIterableRest.js")();
  }
  module.exports = _slicedToArray, module.exports.__esModule = true, module.exports["default"] = module.exports;
},14,[15,16,17,19],"node_modules/@babel/runtime/helpers/slicedToArray.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  function _arrayWithHoles(r) {
    if (Array.isArray(r)) return r;
  }
  module.exports = _arrayWithHoles, module.exports.__esModule = true, module.exports["default"] = module.exports;
},15,null,"node_modules/@babel/runtime/helpers/arrayWithHoles.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  function _iterableToArrayLimit(r, l) {
    var t = null == r ? null : "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"];
    if (null != t) {
      var e,
        n,
        i,
        u,
        a = [],
        f = !0,
        o = !1;
      try {
        if (i = (t = t.call(r)).next, 0 === l) {
          if (Object(t) !== t) return;
          f = !1;
        } else for (; !(f = (e = i.call(t)).done) && (a.push(e.value), a.length !== l); f = !0);
      } catch (r) {
        o = !0, n = r;
      } finally {
        try {
          if (!f && null != t["return"] && (u = t["return"](), Object(u) !== u)) return;
        } finally {
          if (o) throw n;
        }
      }
      return a;
    }
  }
  module.exports = _iterableToArrayLimit, module.exports.__esModule = true, module.exports["default"] = module.exports;
},16,null,"node_modules/@babel/runtime/helpers/iterableToArrayLimit.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  function _unsupportedIterableToArray(r, a) {
    if (r) {
      if ("string" == typeof r) return require(_dependencyMap[0], "./arrayLikeToArray.js")(r, a);
      var t = {}.toString.call(r).slice(8, -1);
      return "Object" === t && r.constructor && (t = r.constructor.name), "Map" === t || "Set" === t ? Array.from(r) : "Arguments" === t || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t) ? require(_dependencyMap[0], "./arrayLikeToArray.js")(r, a) : void 0;
    }
  }
  module.exports = _unsupportedIterableToArray, module.exports.__esModule = true, module.exports["default"] = module.exports;
},17,[18],"node_modules/@babel/runtime/helpers/unsupportedIterableToArray.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  function _arrayLikeToArray(r, a) {
    (null == a || a > r.length) && (a = r.length);
    for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e];
    return n;
  }
  module.exports = _arrayLikeToArray, module.exports.__esModule = true, module.exports["default"] = module.exports;
},18,null,"node_modules/@babel/runtime/helpers/arrayLikeToArray.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  function _nonIterableRest() {
    throw new TypeError("Invalid attempt to destructure non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.");
  }
  module.exports = _nonIterableRest, module.exports.__esModule = true, module.exports["default"] = module.exports;
},19,null,"node_modules/@babel/runtime/helpers/nonIterableRest.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.default = void 0;
  var BatchedBridge = new (require(_dependencyMap[0], "./MessageQueue").default)();
  Object.defineProperty(global, '__fbBatchedBridge', {
    configurable: true,
    value: BatchedBridge
  });
  var _default = exports.default = BatchedBridge;
},20,[21],"node_modules/react-native/Libraries/BatchedBridge/BatchedBridge.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  'use strict';

  var _interopRequireDefault = require(_dependencyMap[0], "@babel/runtime/helpers/interopRequireDefault");
  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.default = void 0;
  var _classCallCheck2 = _interopRequireDefault(require(_dependencyMap[1], "@babel/runtime/helpers/classCallCheck"));
  var _createClass2 = _interopRequireDefault(require(_dependencyMap[2], "@babel/runtime/helpers/createClass"));
  var TO_JS = 0;
  var TO_NATIVE = 1;
  var MODULE_IDS = 0;
  var METHOD_IDS = 1;
  var PARAMS = 2;
  var MIN_TIME_BETWEEN_FLUSHES_MS = 5;
  var TRACE_TAG_REACT = 1 << 13;
  var DEBUG_INFO_LIMIT = 32;
  var MessageQueue = /*#__PURE__*/function () {
    function MessageQueue() {
      (0, _classCallCheck2.default)(this, MessageQueue);
      this._lazyCallableModules = {};
      this._queue = [[], [], [], 0];
      this._successCallbacks = new Map();
      this._failureCallbacks = new Map();
      this._callID = 0;
      this._lastFlush = 0;
      this._eventLoopStartTime = Date.now();
      this._reactNativeMicrotasksCallback = null;
      if (__DEV__) {
        this._debugInfo = {};
        this._remoteModuleTable = {};
        this._remoteMethodTable = {};
      }
      this.callFunctionReturnFlushedQueue = this.callFunctionReturnFlushedQueue.bind(this);
      this.flushedQueue = this.flushedQueue.bind(this);
      this.invokeCallbackAndReturnFlushedQueue = this.invokeCallbackAndReturnFlushedQueue.bind(this);
    }
    return (0, _createClass2.default)(MessageQueue, [{
      key: "callFunctionReturnFlushedQueue",
      value: function callFunctionReturnFlushedQueue(module, method, args) {
        this.__guard(() => {
          this.__callFunction(module, method, args);
        });
        return this.flushedQueue();
      }
    }, {
      key: "invokeCallbackAndReturnFlushedQueue",
      value: function invokeCallbackAndReturnFlushedQueue(cbID, args) {
        this.__guard(() => {
          this.__invokeCallback(cbID, args);
        });
        return this.flushedQueue();
      }
    }, {
      key: "flushedQueue",
      value: function flushedQueue() {
        this.__guard(() => {
          this.__callReactNativeMicrotasks();
        });
        var queue = this._queue;
        this._queue = [[], [], [], this._callID];
        return queue[0].length ? queue : null;
      }
    }, {
      key: "getEventLoopRunningTime",
      value: function getEventLoopRunningTime() {
        return Date.now() - this._eventLoopStartTime;
      }
    }, {
      key: "registerCallableModule",
      value: function registerCallableModule(name, module) {
        this._lazyCallableModules[name] = () => module;
      }
    }, {
      key: "registerLazyCallableModule",
      value: function registerLazyCallableModule(name, factory) {
        var module;
        var getValue = factory;
        this._lazyCallableModules[name] = () => {
          if (getValue) {
            module = getValue();
            getValue = null;
          }
          return module;
        };
      }
    }, {
      key: "getCallableModule",
      value: function getCallableModule(name) {
        var getValue = this._lazyCallableModules[name];
        return getValue ? getValue() : null;
      }
    }, {
      key: "callNativeSyncHook",
      value: function callNativeSyncHook(moduleID, methodID, params, onFail, onSucc) {
        if (__DEV__) {
          require(_dependencyMap[3], "invariant")(global.nativeCallSyncHook, 'Calling synchronous methods on native ' + 'modules is not supported in Chrome.\n\n Consider providing alternative ' + 'methods to expose this method in debug mode, e.g. by exposing constants ' + 'ahead-of-time.');
        }
        this.processCallbacks(moduleID, methodID, params, onFail, onSucc);
        return global.nativeCallSyncHook(moduleID, methodID, params);
      }
    }, {
      key: "processCallbacks",
      value: function processCallbacks(moduleID, methodID, params, onFail, onSucc) {
        if (onFail || onSucc) {
          if (__DEV__) {
            this._debugInfo[this._callID] = [moduleID, methodID];
            if (this._callID > DEBUG_INFO_LIMIT) {
              delete this._debugInfo[this._callID - DEBUG_INFO_LIMIT];
            }
            if (this._successCallbacks.size > 500) {
              var info = {};
              this._successCallbacks.forEach((_, callID) => {
                var debug = this._debugInfo[callID];
                var module = debug && this._remoteModuleTable[debug[0]];
                var method = debug && this._remoteMethodTable[debug[0]][debug[1]];
                info[callID] = {
                  module,
                  method
                };
              });
              require(_dependencyMap[4], "../Utilities/warnOnce").default('excessive-number-of-pending-callbacks', `Excessive number of pending callbacks: ${this._successCallbacks.size}. Some pending callbacks that might have leaked by never being called from native code: ${require(_dependencyMap[5], "../Utilities/stringifySafe").default(info)}`);
            }
          }
          onFail && params.push(this._callID << 1);
          onSucc && params.push(this._callID << 1 | 1);
          this._successCallbacks.set(this._callID, onSucc);
          this._failureCallbacks.set(this._callID, onFail);
        }
        if (__DEV__) {
          global.nativeTraceBeginAsyncFlow && global.nativeTraceBeginAsyncFlow(TRACE_TAG_REACT, 'native', this._callID);
        }
        this._callID++;
      }
    }, {
      key: "enqueueNativeCall",
      value: function enqueueNativeCall(moduleID, methodID, params, onFail, onSucc) {
        this.processCallbacks(moduleID, methodID, params, onFail, onSucc);
        this._queue[MODULE_IDS].push(moduleID);
        this._queue[METHOD_IDS].push(methodID);
        if (__DEV__) {
          var isValidArgument = val => {
            switch (typeof val) {
              case 'undefined':
              case 'boolean':
              case 'string':
                return true;
              case 'number':
                return isFinite(val);
              case 'object':
                if (val == null) {
                  return true;
                }
                if (Array.isArray(val)) {
                  return val.every(isValidArgument);
                }
                for (var k in val) {
                  if (typeof val[k] !== 'function' && !isValidArgument(val[k])) {
                    return false;
                  }
                }
                return true;
              case 'function':
                return false;
              default:
                return false;
            }
          };
          var replacer = (key, val) => {
            var t = typeof val;
            if (t === 'function') {
              return '<<Function ' + val.name + '>>';
            } else if (t === 'number' && !isFinite(val)) {
              return '<<' + val.toString() + '>>';
            } else {
              return val;
            }
          };
          require(_dependencyMap[3], "invariant")(isValidArgument(params), '%s is not usable as a native method argument', JSON.stringify(params, replacer));
          require(_dependencyMap[6], "../Utilities/deepFreezeAndThrowOnMutationInDev").default(params);
        }
        this._queue[PARAMS].push(params);
        var now = Date.now();
        if (global.nativeFlushQueueImmediate && now - this._lastFlush >= MIN_TIME_BETWEEN_FLUSHES_MS) {
          var queue = this._queue;
          this._queue = [[], [], [], this._callID];
          this._lastFlush = now;
          global.nativeFlushQueueImmediate(queue);
        }
        require(_dependencyMap[7], "../Performance/Systrace").counterEvent('pending_js_to_native_queue', this._queue[0].length);
        if (__DEV__ && this.__spy && isFinite(moduleID)) {
          this.__spy({
            type: TO_NATIVE,
            module: this._remoteModuleTable[moduleID],
            method: this._remoteMethodTable[moduleID][methodID],
            args: params
          });
        } else if (this.__spy) {
          this.__spy({
            type: TO_NATIVE,
            module: moduleID + '',
            method: methodID,
            args: params
          });
        }
      }
    }, {
      key: "createDebugLookup",
      value: function createDebugLookup(moduleID, name, methods) {
        if (__DEV__) {
          this._remoteModuleTable[moduleID] = name;
          this._remoteMethodTable[moduleID] = methods || [];
        }
      }
    }, {
      key: "setReactNativeMicrotasksCallback",
      value: function setReactNativeMicrotasksCallback(fn) {
        this._reactNativeMicrotasksCallback = fn;
      }
    }, {
      key: "__guard",
      value: function __guard(fn) {
        if (this.__shouldPauseOnThrow()) {
          fn();
        } else {
          try {
            fn();
          } catch (error) {
            require(_dependencyMap[8], "../vendor/core/ErrorUtils").default.reportFatalError(error);
          }
        }
      }
    }, {
      key: "__shouldPauseOnThrow",
      value: function __shouldPauseOnThrow() {
        return typeof DebuggerInternal !== 'undefined' && DebuggerInternal.shouldPauseOnThrow === true;
      }
    }, {
      key: "__callReactNativeMicrotasks",
      value: function __callReactNativeMicrotasks() {
        require(_dependencyMap[7], "../Performance/Systrace").trace('JSTimers.callReactNativeMicrotasks()', () => {
          if (this._reactNativeMicrotasksCallback != null) {
            this._reactNativeMicrotasksCallback();
          }
        });
      }
    }, {
      key: "__callFunction",
      value: function __callFunction(module, method, args) {
        this._lastFlush = Date.now();
        this._eventLoopStartTime = this._lastFlush;
        require(_dependencyMap[7], "../Performance/Systrace").trace(__DEV__ || this.__spy ? `${module}.${method}(${require(_dependencyMap[5], "../Utilities/stringifySafe").default(args)})` : `${module}.${method}(...)`, () => {
          if (this.__spy) {
            this.__spy({
              type: TO_JS,
              module,
              method,
              args
            });
          }
          var moduleMethods = this.getCallableModule(module);
          if (!moduleMethods) {
            var callableModuleNames = Object.keys(this._lazyCallableModules);
            var n = callableModuleNames.length;
            var callableModuleNameList = callableModuleNames.join(', ');
            var isBridgelessMode = global.RN$Bridgeless === true ? 'true' : 'false';
            require(_dependencyMap[3], "invariant")(false, `Failed to call into JavaScript module method ${module}.${method}(). Module has not been registered as callable. Bridgeless Mode: ${isBridgelessMode}. Registered callable JavaScript modules (n = ${n}): ${callableModuleNameList}.
          A frequent cause of the error is that the application entry file path is incorrect. This can also happen when the JS bundle is corrupt or there is an early initialization error when loading React Native.`);
          }
          if (!moduleMethods[method]) {
            require(_dependencyMap[3], "invariant")(false, `Failed to call into JavaScript module method ${module}.${method}(). Module exists, but the method is undefined.`);
          }
          moduleMethods[method].apply(moduleMethods, args);
        });
      }
    }, {
      key: "__invokeCallback",
      value: function __invokeCallback(cbID, args) {
        this._lastFlush = Date.now();
        this._eventLoopStartTime = this._lastFlush;
        var callID = cbID >>> 1;
        var isSuccess = cbID & 1;
        var callback = isSuccess ? this._successCallbacks.get(callID) : this._failureCallbacks.get(callID);
        if (__DEV__) {
          var debug = this._debugInfo[callID];
          var module = debug && this._remoteModuleTable[debug[0]];
          var method = debug && this._remoteMethodTable[debug[0]][debug[1]];
          require(_dependencyMap[3], "invariant")(callback, `No callback found with cbID ${cbID} and callID ${callID} for ` + (method ? ` ${module}.${method} - most likely the callback was already invoked` : `module ${module || '<unknown>'}`) + `. Args: '${require(_dependencyMap[5], "../Utilities/stringifySafe").default(args)}'`);
          var profileName = debug ? '<callback for ' + module + '.' + method + '>' : cbID;
          if (this.__spy) {
            this.__spy({
              type: TO_JS,
              module: null,
              method: profileName,
              args
            });
          }
          require(_dependencyMap[7], "../Performance/Systrace").trace(`MessageQueue.invokeCallback(${profileName}, ${require(_dependencyMap[5], "../Utilities/stringifySafe").default(args)})`, () => {
            this._successCallbacks.delete(callID);
            this._failureCallbacks.delete(callID);
            callback(...args);
          });
        } else {
          if (!callback) {
            return;
          }
          this._successCallbacks.delete(callID);
          this._failureCallbacks.delete(callID);
          callback(...args);
        }
      }
    }], [{
      key: "spy",
      value: function spy(spyOrToggle) {
        if (spyOrToggle === true) {
          MessageQueue.prototype.__spy = info => {
            console.log(`${info.type === TO_JS ? 'N->JS' : 'JS->N'} : ` + `${info.module != null ? info.module + '.' : ''}${info.method}` + `(${JSON.stringify(info.args)})`);
          };
        } else if (spyOrToggle === false) {
          MessageQueue.prototype.__spy = null;
        } else {
          MessageQueue.prototype.__spy = spyOrToggle;
        }
      }
    }]);
  }();
  var _default = exports.default = MessageQueue;
},21,[1,22,23,12,27,28,29,30,31],"node_modules/react-native/Libraries/BatchedBridge/MessageQueue.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  function _classCallCheck(a, n) {
    if (!(a instanceof n)) throw new TypeError("Cannot call a class as a function");
  }
  module.exports = _classCallCheck, module.exports.__esModule = true, module.exports["default"] = module.exports;
},22,null,"node_modules/@babel/runtime/helpers/classCallCheck.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  function _defineProperties(e, r) {
    for (var t = 0; t < r.length; t++) {
      var o = r[t];
      o.enumerable = o.enumerable || !1, o.configurable = !0, "value" in o && (o.writable = !0), Object.defineProperty(e, require(_dependencyMap[0], "./toPropertyKey.js")(o.key), o);
    }
  }
  function _createClass(e, r, t) {
    return r && _defineProperties(e.prototype, r), t && _defineProperties(e, t), Object.defineProperty(e, "prototype", {
      writable: !1
    }), e;
  }
  module.exports = _createClass, module.exports.__esModule = true, module.exports["default"] = module.exports;
},23,[24],"node_modules/@babel/runtime/helpers/createClass.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  function toPropertyKey(t) {
    var i = require(_dependencyMap[0], "./toPrimitive.js")(t, "string");
    return "symbol" == require(_dependencyMap[1], "./typeof.js")["default"](i) ? i : i + "";
  }
  module.exports = toPropertyKey, module.exports.__esModule = true, module.exports["default"] = module.exports;
},24,[25,26],"node_modules/@babel/runtime/helpers/toPropertyKey.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  function toPrimitive(t, e) {
    if ("object" != require(_dependencyMap[0], "./typeof.js")["default"](t) || !t) return t;
    var r;
    if ("undefined" != typeof Symbol && void 0 !== (r = t[Symbol.toPrimitive])) {
      var i = r.call(t, e || "default");
      if ("object" != require(_dependencyMap[0], "./typeof.js")["default"](i)) return i;
      throw new TypeError("@@toPrimitive must return a primitive value.");
    }
    return ("string" === e ? String : Number)(t);
  }
  module.exports = toPrimitive, module.exports.__esModule = true, module.exports["default"] = module.exports;
},25,[26],"node_modules/@babel/runtime/helpers/toPrimitive.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  function _typeof(o) {
    "@babel/helpers - typeof";

    return module.exports = _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function (o) {
      return typeof o;
    } : function (o) {
      return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o;
    }, module.exports.__esModule = true, module.exports["default"] = module.exports, _typeof(o);
  }
  module.exports = _typeof, module.exports.__esModule = true, module.exports["default"] = module.exports;
},26,null,"node_modules/@babel/runtime/helpers/typeof.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.default = void 0;
  var warnedKeys = {};
  function warnOnce(key, message) {
    if (warnedKeys[key]) {
      return;
    }
    console.warn(message);
    warnedKeys[key] = true;
  }
  var _default = exports.default = warnOnce;
},27,null,"node_modules/react-native/Libraries/Utilities/warnOnce.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  var _interopRequireDefault = require(_dependencyMap[0], "@babel/runtime/helpers/interopRequireDefault");
  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.createStringifySafeWithLimits = createStringifySafeWithLimits;
  exports.default = void 0;
  var _invariant = _interopRequireDefault(require(_dependencyMap[1], "invariant"));
  function createStringifySafeWithLimits(limits) {
    var _limits$maxDepth = limits.maxDepth,
      maxDepth = _limits$maxDepth === void 0 ? Number.POSITIVE_INFINITY : _limits$maxDepth,
      _limits$maxStringLimi = limits.maxStringLimit,
      maxStringLimit = _limits$maxStringLimi === void 0 ? Number.POSITIVE_INFINITY : _limits$maxStringLimi,
      _limits$maxArrayLimit = limits.maxArrayLimit,
      maxArrayLimit = _limits$maxArrayLimit === void 0 ? Number.POSITIVE_INFINITY : _limits$maxArrayLimit,
      _limits$maxObjectKeys = limits.maxObjectKeysLimit,
      maxObjectKeysLimit = _limits$maxObjectKeys === void 0 ? Number.POSITIVE_INFINITY : _limits$maxObjectKeys;
    var stack = [];
    function replacer(key, value) {
      while (stack.length && this !== stack[0]) {
        stack.shift();
      }
      if (typeof value === 'string') {
        var truncatedString = '...(truncated)...';
        if (value.length > maxStringLimit + truncatedString.length) {
          return value.substring(0, maxStringLimit) + truncatedString;
        }
        return value;
      }
      if (typeof value !== 'object' || value === null) {
        return value;
      }
      var retval = value;
      if (Array.isArray(value)) {
        if (stack.length >= maxDepth) {
          retval = `[ ... array with ${value.length} values ... ]`;
        } else if (value.length > maxArrayLimit) {
          retval = value.slice(0, maxArrayLimit).concat([`... extra ${value.length - maxArrayLimit} values truncated ...`]);
        }
      } else {
        (0, _invariant.default)(typeof value === 'object', 'This was already found earlier');
        var keys = Object.keys(value);
        if (stack.length >= maxDepth) {
          retval = `{ ... object with ${keys.length} keys ... }`;
        } else if (keys.length > maxObjectKeysLimit) {
          retval = {};
          for (var k of keys.slice(0, maxObjectKeysLimit)) {
            retval[k] = value[k];
          }
          var truncatedKey = '...(truncated keys)...';
          retval[truncatedKey] = keys.length - maxObjectKeysLimit;
        }
      }
      stack.unshift(retval);
      return retval;
    }
    return function stringifySafe(arg) {
      if (arg === undefined) {
        return 'undefined';
      } else if (arg === null) {
        return 'null';
      } else if (typeof arg === 'function') {
        try {
          return arg.toString();
        } catch {
          return '[function unknown]';
        }
      } else if (arg instanceof Error) {
        return arg.name + ': ' + arg.message;
      } else {
        try {
          var ret = JSON.stringify(arg, replacer);
          if (ret === undefined) {
            return '["' + typeof arg + '" failed to stringify]';
          }
          return ret;
        } catch {
          if (typeof arg.toString === 'function') {
            try {
              return arg.toString();
            } catch {}
          }
        }
      }
      return '["' + typeof arg + '" failed to stringify]';
    };
  }
  var stringifySafe = createStringifySafeWithLimits({
    maxDepth: 10,
    maxStringLimit: 100,
    maxArrayLimit: 50,
    maxObjectKeysLimit: 50
  });
  var _default = exports.default = stringifySafe;
},28,[1,12],"node_modules/react-native/Libraries/Utilities/stringifySafe.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.default = void 0;
  function deepFreezeAndThrowOnMutationInDev(object) {
    if (__DEV__) {
      if (typeof object !== 'object' || object === null || Object.isFrozen(object) || Object.isSealed(object)) {
        return object;
      }
      var keys = Object.keys(object);
      var hasOwnProperty = Object.prototype.hasOwnProperty;
      for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        if (hasOwnProperty.call(object, key)) {
          Object.defineProperty(object, key, {
            get: identity.bind(null, object[key])
          });
          Object.defineProperty(object, key, {
            set: throwOnImmutableMutation.bind(null, key)
          });
        }
      }
      Object.freeze(object);
      Object.seal(object);
      for (var _i = 0; _i < keys.length; _i++) {
        var _key = keys[_i];
        if (hasOwnProperty.call(object, _key)) {
          deepFreezeAndThrowOnMutationInDev(object[_key]);
        }
      }
    }
    return object;
  }
  function throwOnImmutableMutation(key, value) {
    throw Error('You attempted to set the key `' + key + '` with the value `' + JSON.stringify(value) + '` on an object that is meant to be immutable ' + 'and has been frozen.');
  }
  function identity(value) {
    return value;
  }
  var _default = exports.default = deepFreezeAndThrowOnMutationInDev;
},29,null,"node_modules/react-native/Libraries/Utilities/deepFreezeAndThrowOnMutationInDev.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.beginAsyncEvent = beginAsyncEvent;
  exports.beginEvent = beginEvent;
  exports.counterEvent = counterEvent;
  exports.endAsyncEvent = endAsyncEvent;
  exports.endEvent = endEvent;
  exports.isEnabled = isEnabled;
  exports.setEnabled = setEnabled;
  exports.trace = trace;
  var TRACE_TAG_REACT = 1 << 13;
  var _asyncCookie = 0;
  function isEnabled() {
    return global.nativeTraceIsTracing ? global.nativeTraceIsTracing(TRACE_TAG_REACT) : Boolean(global.__RCTProfileIsProfiling);
  }
  function setEnabled(_doEnable) {}
  function beginEvent(eventName, args) {
    if (isEnabled()) {
      var eventNameString = typeof eventName === 'function' ? eventName() : eventName;
      global.nativeTraceBeginSection(TRACE_TAG_REACT, eventNameString, args);
    }
  }
  function endEvent(args) {
    if (isEnabled()) {
      global.nativeTraceEndSection(TRACE_TAG_REACT, args);
    }
  }
  function trace(eventName, fn, args) {
    if (isEnabled()) {
      var eventNameString = typeof eventName === 'function' ? eventName() : eventName;
      global.nativeTraceBeginSection(TRACE_TAG_REACT, eventNameString, args);
      try {
        return fn();
      } finally {
        global.nativeTraceEndSection(TRACE_TAG_REACT);
      }
    }
    return fn();
  }
  function beginAsyncEvent(eventName, args) {
    var cookie = _asyncCookie;
    if (isEnabled()) {
      _asyncCookie++;
      var eventNameString = typeof eventName === 'function' ? eventName() : eventName;
      global.nativeTraceBeginAsyncSection(TRACE_TAG_REACT, eventNameString, cookie, args);
    }
    return cookie;
  }
  function endAsyncEvent(eventName, cookie, args) {
    if (isEnabled()) {
      var eventNameString = typeof eventName === 'function' ? eventName() : eventName;
      global.nativeTraceEndAsyncSection(TRACE_TAG_REACT, eventNameString, cookie, args);
    }
  }
  function counterEvent(eventName, value) {
    if (isEnabled()) {
      var eventNameString = typeof eventName === 'function' ? eventName() : eventName;
      global.nativeTraceCounter && global.nativeTraceCounter(TRACE_TAG_REACT, eventNameString, value);
    }
  }
  if (__DEV__) {
    var Systrace = {
      isEnabled,
      setEnabled,
      beginEvent,
      endEvent,
      trace,
      beginAsyncEvent,
      endAsyncEvent,
      counterEvent
    };
    global[(global.__METRO_GLOBAL_PREFIX__ || '') + '__SYSTRACE'] = Systrace;
  }
},30,null,"node_modules/react-native/Libraries/Performance/Systrace.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.default = void 0;
  var _default = exports.default = global.ErrorUtils;
},31,null,"node_modules/react-native/Libraries/vendor/core/ErrorUtils.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.default = void 0;
  function defineLazyObjectProperty(object, name, descriptor) {
    var get = descriptor.get;
    var enumerable = descriptor.enumerable !== false;
    var writable = descriptor.writable !== false;
    var value;
    var valueSet = false;
    function getValue() {
      if (!valueSet) {
        valueSet = true;
        setValue(get());
      }
      return value;
    }
    function setValue(newValue) {
      value = newValue;
      valueSet = true;
      Object.defineProperty(object, name, {
        value: newValue,
        configurable: true,
        enumerable,
        writable
      });
    }
    Object.defineProperty(object, name, {
      get: getValue,
      set: setValue,
      configurable: true,
      enumerable
    });
  }
  var _default = exports.default = defineLazyObjectProperty;
},32,null,"node_modules/react-native/Libraries/Utilities/defineLazyObjectProperty.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  'use strict';

  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.default = void 0;
  function processAspectRatio(aspectRatio) {
    if (typeof aspectRatio === 'number') {
      return aspectRatio;
    }
    if (typeof aspectRatio !== 'string') {
      if (__DEV__) {
        require(_dependencyMap[0], "invariant")(!aspectRatio, 'aspectRatio must either be a number, a ratio string or `auto`. You passed: %s', aspectRatio);
      }
      return;
    }
    var matches = aspectRatio.split('/').map(s => s.trim());
    if (matches.includes('auto')) {
      if (__DEV__) {
        require(_dependencyMap[0], "invariant")(matches.length, 'aspectRatio does not support `auto <ratio>`. You passed: %s', aspectRatio);
      }
      return;
    }
    var hasNonNumericValues = matches.some(n => Number.isNaN(Number(n)));
    if (__DEV__) {
      require(_dependencyMap[0], "invariant")(!hasNonNumericValues && (matches.length === 1 || matches.length === 2), 'aspectRatio must either be a number, a ratio string or `auto`. You passed: %s', aspectRatio);
    }
    if (hasNonNumericValues) {
      return;
    }
    if (matches.length === 2) {
      return Number(matches[0]) / Number(matches[1]);
    }
    return Number(matches[0]);
  }
  var _default = exports.default = processAspectRatio;
},33,[12],"node_modules/react-native/Libraries/StyleSheet/processAspectRatio.js");
__d(function (global, require, _$$_IMPORT_DEFAULT, _$$_IMPORT_ALL, module, exports, _dependencyMap) {
  'use strict';

  var _interopRequireDefault = require(_dependencyMap[0], "@babel/runtime/helpers/interopRequireDefault");
  Object.defineProperty(exports, "__esModule", {
    value: true
  });
  exports.default = processBackgroundImage;
  var _slicedToArray2 = _interopRequireDefault(require(_dependencyMap[1], "@babel/runtime/helpers/slicedToArray"));
  var NEWLINE_REGEX = /\n/g;
  var GRADIENT_REGEX = /^(linear|radial)-gradient\(((?:\([^)]*\)|[^()])*)\)/;
  var COMMA_SPLIT_REGEX = /,(?![^(]*\))/;
  var WHITESPACE_SPLIT_REGEX = /\s+/;
  var COLOR_STOP_PARTS_REGEX = /\S+\([^)]*\)|\S+/g;
  var WHITESPACE_NORMALIZE_REGEX = /\s+/g;
  var LINEAR_GRADIENT_DIRECTION_REGEX = /^to\s+(?:top|bottom|left|right)(?:\s+(?:top|bottom|left|right))?/i;
  var LINEAR_GRADIENT_ANGLE_UNIT_REGEX = /^([+-]?\d*\.?\d+)(deg|grad|rad|turn)$/i;
  var LINEAR_GRADIENT_DEFAULT_DIRECTION = {
    type: 'angle',
    value: 180
  };
  var DEFAULT_RADIAL_SHAPE = 'ellipse';
  var DEFAULT_RADIAL_SIZE = 'farthest-corner';
  var DEFAULT_RADIAL_POSITION = {
    top: '50%',
    left: '50%'
  };
  function processBackgroundImage(backgroundImage) {
    var result = [];
    if (backgroundImage == null) {
      return result;
    }
    if (typeof backgroundImage === 'string') {
      result = parseBackgroundImageCSSString(backgroundImage.replace(NEWLINE_REGEX, ' '));
    } else if (Array.isArray(backgroundImage)) {
      for (var bgImage of backgroundImage) {
        var processedColorStops = processColorStops(bgImage);
        if (processedColorStops == null) {
          return [];
        }
        if (bgImage.type === 'linear-gradient') {
          var direction = LINEAR_GRADIENT_DEFAULT_DIRECTION;
          var bgDirection = bgImage.direction != null ? bgImage.direction.toLowerCase() : null;
          if (bgDirection != null) {
            if (LINEAR_GRADIENT_ANGLE_UNIT_REGEX.test(bgDirection)) {
              var parsedAngle = getAngleInDegrees(bgDirection);
              if (parsedAngle != null) {
                direction = {
                  type: 'angle',
                  value: parsedAngle
                };
              } else {
                return [];
              }
            } else if (LINEAR_GRADIENT_DIRECTION_REGEX.test(bgDirection)) {
              var parsedDirection = getDirectionForKeyword(bgDirection);
              if (parsedDirection != null) {
                direction = parsedDirection;
              } else {
                return [];
              }
            } else {
              return [];
            }
          }
          result = result.concat({
            type: 'linear-gradient',
            direction,
            colorStops: processedColorStops
          });
        } else if (bgImage.type === 'radial-gradient') {
          var shape = DEFAULT_RADIAL_SHAPE;
          var size = DEFAULT_RADIAL_SIZE;
          var position = {
            ...DEFAULT_RADIAL_POSITION
          };
          if (bgImage.shape != null) {
            if (bgImage.shape === 'circle' || bgImage.shape === 'ellipse') {
              shape = bgImage.shape;
            } else {
              return [];
            }
          }
          if (bgImage.size != null) {
            if (typeof bgImage.size === 'string' && (bgImage.size === 'closest-side' || bgImage.size === 'closest-corner' || bgImage.size === 'farthest-side' || bgImage.size === 'farthest-corner')) {
              size = bgImage.size;
            } else if (typeof bgImage.size === 'object' && bgImage.size.x != null && bgImage.size.y != null) {
              size = {
                x: bgImage.size.x,
                y: bgImage.size.y
      