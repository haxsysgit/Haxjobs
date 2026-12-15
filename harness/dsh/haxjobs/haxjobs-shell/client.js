window.__ModuleLoader__.load({
  id: '@local/dsh-haxjobs-shell',
  factory(require) {
    // Plan 029 B1: framer-motion, bundled into this module, made once on first use.
    let __haxMotion = null
    function motionLib() {
      if (__haxMotion) return __haxMotion
      __haxMotion = (function (require) {
        var module = { exports: {} }
        var exports = module.exports
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// hax-motion.js
var hax_motion_exports = {};
__export(hax_motion_exports, {
  AcceleratedAnimation: () => AcceleratedAnimation,
  AnimatePresence: () => AnimatePresence,
  AnimateSharedLayout: () => AnimateSharedLayout,
  DeprecatedLayoutGroupContext: () => DeprecatedLayoutGroupContext,
  DragControls: () => DragControls,
  FlatTree: () => FlatTree,
  LayoutGroup: () => LayoutGroup,
  LayoutGroupContext: () => LayoutGroupContext,
  LazyMotion: () => LazyMotion,
  MotionConfig: () => MotionConfig,
  MotionConfigContext: () => MotionConfigContext,
  MotionContext: () => MotionContext,
  MotionGlobalConfig: () => MotionGlobalConfig,
  MotionValue: () => MotionValue,
  PresenceContext: () => PresenceContext,
  Reorder: () => namespace_exports,
  SwitchLayoutGroupContext: () => SwitchLayoutGroupContext,
  VisualElement: () => VisualElement,
  addPointerEvent: () => addPointerEvent,
  addPointerInfo: () => addPointerInfo,
  addScaleCorrector: () => addScaleCorrector,
  animate: () => animate,
  animateMini: () => animateMini,
  animateValue: () => animateValue,
  animateVisualElement: () => animateVisualElement,
  animationControls: () => animationControls,
  animations: () => animations,
  anticipate: () => anticipate,
  backIn: () => backIn,
  backInOut: () => backInOut,
  backOut: () => backOut,
  buildTransform: () => buildTransform,
  calcLength: () => calcLength,
  cancelFrame: () => cancelFrame,
  cancelSync: () => cancelSync,
  circIn: () => circIn,
  circInOut: () => circInOut,
  circOut: () => circOut,
  clamp: () => clamp,
  color: () => color,
  complex: () => complex,
  createBox: () => createBox,
  createRendererMotionComponent: () => createRendererMotionComponent,
  createScopedAnimate: () => createScopedAnimate,
  cubicBezier: () => cubicBezier,
  delay: () => delay,
  disableInstantTransitions: () => disableInstantTransitions,
  distance: () => distance,
  distance2D: () => distance2D,
  domAnimation: () => domAnimation,
  domMax: () => domMax,
  domMin: () => domMin,
  easeIn: () => easeIn,
  easeInOut: () => easeInOut,
  easeOut: () => easeOut,
  filterProps: () => filterProps,
  findSpring: () => findSpring,
  frame: () => frame,
  frameData: () => frameData,
  frameSteps: () => frameSteps,
  inView: () => inView,
  inertia: () => inertia,
  interpolate: () => interpolate,
  invariant: () => invariant,
  isBrowser: () => isBrowser,
  isDragActive: () => isDragActive,
  isMotionComponent: () => isMotionComponent,
  isMotionValue: () => isMotionValue,
  isValidMotionProp: () => isValidMotionProp,
  keyframes: () => keyframes,
  m: () => m,
  makeUseVisualState: () => makeUseVisualState,
  mirrorEasing: () => mirrorEasing,
  mix: () => mix,
  motion: () => motion,
  motionValue: () => motionValue,
  noop: () => noop,
  optimizedAppearDataAttribute: () => optimizedAppearDataAttribute,
  pipe: () => pipe,
  progress: () => progress,
  px: () => px,
  resolveMotionValue: () => resolveMotionValue,
  reverseEasing: () => reverseEasing,
  scroll: () => scroll,
  scrollInfo: () => scrollInfo,
  spring: () => spring,
  stagger: () => stagger,
  startOptimizedAppearAnimation: () => startOptimizedAppearAnimation,
  steps: () => steps,
  sync: () => sync,
  time: () => time,
  transform: () => transform,
  unwrapMotionComponent: () => unwrapMotionComponent,
  useAnimate: () => useAnimate,
  useAnimateMini: () => useAnimateMini,
  useAnimation: () => useAnimation,
  useAnimationControls: () => useAnimationControls,
  useAnimationFrame: () => useAnimationFrame,
  useCycle: () => useCycle,
  useDeprecatedAnimatedState: () => useAnimatedState,
  useDeprecatedInvertedScale: () => useInvertedScale,
  useDomEvent: () => useDomEvent,
  useDragControls: () => useDragControls,
  useElementScroll: () => useElementScroll,
  useForceUpdate: () => useForceUpdate,
  useInView: () => useInView,
  useInstantLayoutTransition: () => useInstantLayoutTransition,
  useInstantTransition: () => useInstantTransition,
  useIsPresent: () => useIsPresent,
  useIsomorphicLayoutEffect: () => useIsomorphicLayoutEffect,
  useMotionTemplate: () => useMotionTemplate,
  useMotionValue: () => useMotionValue,
  useMotionValueEvent: () => useMotionValueEvent,
  usePresence: () => usePresence,
  useReducedMotion: () => useReducedMotion,
  useReducedMotionConfig: () => useReducedMotionConfig,
  useResetProjection: () => useResetProjection,
  useScroll: () => useScroll,
  useSpring: () => useSpring,
  useTime: () => useTime,
  useTransform: () => useTransform,
  useUnmountEffect: () => useUnmountEffect,
  useVelocity: () => useVelocity,
  useViewportScroll: () => useViewportScroll,
  useWillChange: () => useWillChange,
  visualElementStore: () => visualElementStore,
  wrap: () => wrap
});
module.exports = __toCommonJS(hax_motion_exports);

// node_modules/framer-motion/dist/es/components/AnimatePresence/index.mjs
var import_jsx_runtime3 = require("react/jsx-runtime");
var import_react10 = require("react");

// node_modules/framer-motion/dist/es/context/LayoutGroupContext.mjs
var import_react = require("react");
var LayoutGroupContext = (0, import_react.createContext)({});

// node_modules/framer-motion/dist/es/utils/use-constant.mjs
var import_react2 = require("react");
function useConstant(init) {
  const ref = (0, import_react2.useRef)(null);
  if (ref.current === null) {
    ref.current = init();
  }
  return ref.current;
}

// node_modules/framer-motion/dist/es/components/AnimatePresence/PresenceChild.mjs
var import_jsx_runtime2 = require("react/jsx-runtime");
var React2 = __toESM(require("react"), 1);
var import_react6 = require("react");

// node_modules/framer-motion/dist/es/context/PresenceContext.mjs
var import_react3 = require("react");
var PresenceContext = (0, import_react3.createContext)(null);

// node_modules/framer-motion/dist/es/components/AnimatePresence/PopChild.mjs
var import_jsx_runtime = require("react/jsx-runtime");
var React = __toESM(require("react"), 1);
var import_react5 = require("react");

// node_modules/framer-motion/dist/es/context/MotionConfigContext.mjs
var import_react4 = require("react");
var MotionConfigContext = (0, import_react4.createContext)({
  transformPagePoint: (p) => p,
  isStatic: false,
  reducedMotion: "never"
});

// node_modules/framer-motion/dist/es/components/AnimatePresence/PopChild.mjs
var PopChildMeasure = class extends React.Component {
  getSnapshotBeforeUpdate(prevProps) {
    const element = this.props.childRef.current;
    if (element && prevProps.isPresent && !this.props.isPresent) {
      const size = this.props.sizeRef.current;
      size.height = element.offsetHeight || 0;
      size.width = element.offsetWidth || 0;
      size.top = element.offsetTop;
      size.left = element.offsetLeft;
    }
    return null;
  }
  /**
   * Required with getSnapshotBeforeUpdate to stop React complaining.
   */
  componentDidUpdate() {
  }
  render() {
    return this.props.children;
  }
};
function PopChild({ children, isPresent: isPresent2 }) {
  const id4 = (0, import_react5.useId)();
  const ref = (0, import_react5.useRef)(null);
  const size = (0, import_react5.useRef)({
    width: 0,
    height: 0,
    top: 0,
    left: 0
  });
  const { nonce } = (0, import_react5.useContext)(MotionConfigContext);
  (0, import_react5.useInsertionEffect)(() => {
    const { width, height, top, left } = size.current;
    if (isPresent2 || !ref.current || !width || !height)
      return;
    ref.current.dataset.motionPopId = id4;
    const style = document.createElement("style");
    if (nonce)
      style.nonce = nonce;
    document.head.appendChild(style);
    if (style.sheet) {
      style.sheet.insertRule(`
          [data-motion-pop-id="${id4}"] {
            position: absolute !important;
            width: ${width}px !important;
            height: ${height}px !important;
            top: ${top}px !important;
            left: ${left}px !important;
          }
        `);
    }
    return () => {
      document.head.removeChild(style);
    };
  }, [isPresent2]);
  return (0, import_jsx_runtime.jsx)(PopChildMeasure, { isPresent: isPresent2, childRef: ref, sizeRef: size, children: React.cloneElement(children, { ref }) });
}

// node_modules/framer-motion/dist/es/components/AnimatePresence/PresenceChild.mjs
var PresenceChild = ({ children, initial, isPresent: isPresent2, onExitComplete, custom, presenceAffectsLayout, mode }) => {
  const presenceChildren = useConstant(newChildrenMap);
  const id4 = (0, import_react6.useId)();
  const memoizedOnExitComplete = (0, import_react6.useCallback)((childId) => {
    presenceChildren.set(childId, true);
    for (const isComplete of presenceChildren.values()) {
      if (!isComplete)
        return;
    }
    onExitComplete && onExitComplete();
  }, [presenceChildren, onExitComplete]);
  const context = (0, import_react6.useMemo)(
    () => ({
      id: id4,
      initial,
      isPresent: isPresent2,
      custom,
      onExitComplete: memoizedOnExitComplete,
      register: (childId) => {
        presenceChildren.set(childId, false);
        return () => presenceChildren.delete(childId);
      }
    }),
    /**
     * If the presence of a child affects the layout of the components around it,
     * we want to make a new context value to ensure they get re-rendered
     * so they can detect that layout change.
     */
    presenceAffectsLayout ? [Math.random(), memoizedOnExitComplete] : [isPresent2, memoizedOnExitComplete]
  );
  (0, import_react6.useMemo)(() => {
    presenceChildren.forEach((_, key) => presenceChildren.set(key, false));
  }, [isPresent2]);
  React2.useEffect(() => {
    !isPresent2 && !presenceChildren.size && onExitComplete && onExitComplete();
  }, [isPresent2]);
  if (mode === "popLayout") {
    children = (0, import_jsx_runtime2.jsx)(PopChild, { isPresent: isPresent2, children });
  }
  return (0, import_jsx_runtime2.jsx)(PresenceContext.Provider, { value: context, children });
};
function newChildrenMap() {
  return /* @__PURE__ */ new Map();
}

// node_modules/framer-motion/dist/es/components/AnimatePresence/use-presence.mjs
var import_react7 = require("react");
function usePresence(subscribe = true) {
  const context = (0, import_react7.useContext)(PresenceContext);
  if (context === null)
    return [true, null];
  const { isPresent: isPresent2, onExitComplete, register } = context;
  const id4 = (0, import_react7.useId)();
  (0, import_react7.useEffect)(() => {
    if (subscribe)
      register(id4);
  }, [subscribe]);
  const safeToRemove = (0, import_react7.useCallback)(() => subscribe && onExitComplete && onExitComplete(id4), [id4, onExitComplete, subscribe]);
  return !isPresent2 && onExitComplete ? [false, safeToRemove] : [true];
}
function useIsPresent() {
  return isPresent((0, import_react7.useContext)(PresenceContext));
}
function isPresent(context) {
  return context === null ? true : context.isPresent;
}

// node_modules/framer-motion/dist/es/components/AnimatePresence/utils.mjs
var import_react8 = require("react");
var getChildKey = (child) => child.key || "";
function onlyElements(children) {
  const filtered = [];
  import_react8.Children.forEach(children, (child) => {
    if ((0, import_react8.isValidElement)(child))
      filtered.push(child);
  });
  return filtered;
}

// node_modules/framer-motion/dist/es/utils/use-isomorphic-effect.mjs
var import_react9 = require("react");

// node_modules/framer-motion/dist/es/utils/is-browser.mjs
var isBrowser = typeof window !== "undefined";

// node_modules/framer-motion/dist/es/utils/use-isomorphic-effect.mjs
var useIsomorphicLayoutEffect = isBrowser ? import_react9.useLayoutEffect : import_react9.useEffect;

// node_modules/framer-motion/dist/es/components/AnimatePresence/index.mjs
var AnimatePresence = ({ children, custom, initial = true, onExitComplete, presenceAffectsLayout = true, mode = "sync", propagate = false }) => {
  const [isParentPresent, safeToRemove] = usePresence(propagate);
  const presentChildren = (0, import_react10.useMemo)(() => onlyElements(children), [children]);
  const presentKeys = propagate && !isParentPresent ? [] : presentChildren.map(getChildKey);
  const isInitialRender = (0, import_react10.useRef)(true);
  const pendingPresentChildren = (0, import_react10.useRef)(presentChildren);
  const exitComplete = useConstant(() => /* @__PURE__ */ new Map());
  const [diffedChildren, setDiffedChildren] = (0, import_react10.useState)(presentChildren);
  const [renderedChildren, setRenderedChildren] = (0, import_react10.useState)(presentChildren);
  useIsomorphicLayoutEffect(() => {
    isInitialRender.current = false;
    pendingPresentChildren.current = presentChildren;
    for (let i = 0; i < renderedChildren.length; i++) {
      const key = getChildKey(renderedChildren[i]);
      if (!presentKeys.includes(key)) {
        if (exitComplete.get(key) !== true) {
          exitComplete.set(key, false);
        }
      } else {
        exitComplete.delete(key);
      }
    }
  }, [renderedChildren, presentKeys.length, presentKeys.join("-")]);
  const exitingChildren = [];
  if (presentChildren !== diffedChildren) {
    let nextChildren = [...presentChildren];
    for (let i = 0; i < renderedChildren.length; i++) {
      const child = renderedChildren[i];
      const key = getChildKey(child);
      if (!presentKeys.includes(key)) {
        nextChildren.splice(i, 0, child);
        exitingChildren.push(child);
      }
    }
    if (mode === "wait" && exitingChildren.length) {
      nextChildren = exitingChildren;
    }
    setRenderedChildren(onlyElements(nextChildren));
    setDiffedChildren(presentChildren);
    return;
  }
  if (false) {
    console.warn(`You're attempting to animate multiple children within AnimatePresence, but its mode is set to "wait". This will lead to odd visual behaviour.`);
  }
  const { forceRender } = (0, import_react10.useContext)(LayoutGroupContext);
  return (0, import_jsx_runtime3.jsx)(import_jsx_runtime3.Fragment, { children: renderedChildren.map((child) => {
    const key = getChildKey(child);
    const isPresent2 = propagate && !isParentPresent ? false : presentChildren === renderedChildren || presentKeys.includes(key);
    const onExit = () => {
      if (exitComplete.has(key)) {
        exitComplete.set(key, true);
      } else {
        return;
      }
      let isEveryExitComplete = true;
      exitComplete.forEach((isExitComplete) => {
        if (!isExitComplete)
          isEveryExitComplete = false;
      });
      if (isEveryExitComplete) {
        forceRender === null || forceRender === void 0 ? void 0 : forceRender();
        setRenderedChildren(pendingPresentChildren.current);
        propagate && (safeToRemove === null || safeToRemove === void 0 ? void 0 : safeToRemove());
        onExitComplete && onExitComplete();
      }
    };
    return (0, import_jsx_runtime3.jsx)(PresenceChild, { isPresent: isPresent2, initial: !isInitialRender.current || initial ? void 0 : false, custom: isPresent2 ? void 0 : custom, presenceAffectsLayout, mode, onExitComplete: isPresent2 ? void 0 : onExit, children: child }, key);
  }) });
};

// node_modules/framer-motion/dist/es/components/LayoutGroup/index.mjs
var import_jsx_runtime4 = require("react/jsx-runtime");
var import_react14 = require("react");

// node_modules/framer-motion/dist/es/context/DeprecatedLayoutGroupContext.mjs
var import_react11 = require("react");
var DeprecatedLayoutGroupContext = (0, import_react11.createContext)(null);

// node_modules/framer-motion/dist/es/utils/use-force-update.mjs
var import_react13 = require("react");

// node_modules/framer-motion/dist/es/utils/use-is-mounted.mjs
var import_react12 = require("react");
function useIsMounted() {
  const isMounted = (0, import_react12.useRef)(false);
  useIsomorphicLayoutEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);
  return isMounted;
}

// node_modules/motion-utils/dist/es/noop.mjs
var noop = /* @__NO_SIDE_EFFECTS__ */ (any) => any;

// node_modules/motion-utils/dist/es/errors.mjs
var warning = noop;
var invariant = noop;
if (false) {
  warning = (check, message) => {
    if (!check && typeof console !== "undefined") {
      console.warn(message);
    }
  };
  invariant = (check, message) => {
    if (!check) {
      throw new Error(message);
    }
  };
}

// node_modules/motion-utils/dist/es/memo.mjs
// @__NO_SIDE_EFFECTS__
function memo(callback) {
  let result;
  return () => {
    if (result === void 0)
      result = callback();
    return result;
  };
}

// node_modules/motion-utils/dist/es/progress.mjs
var progress = /* @__NO_SIDE_EFFECTS__ */ (from, to, value) => {
  const toFromDifference = to - from;
  return toFromDifference === 0 ? 1 : (value - from) / toFromDifference;
};

// node_modules/motion-utils/dist/es/time-conversion.mjs
var secondsToMilliseconds = /* @__NO_SIDE_EFFECTS__ */ (seconds) => seconds * 1e3;
var millisecondsToSeconds = /* @__NO_SIDE_EFFECTS__ */ (milliseconds) => milliseconds / 1e3;

// node_modules/framer-motion/dist/es/utils/GlobalConfig.mjs
var MotionGlobalConfig = {
  skipAnimations: false,
  useManualTiming: false
};

// node_modules/framer-motion/dist/es/frameloop/render-step.mjs
function createRenderStep(runNextFrame) {
  let thisFrame = /* @__PURE__ */ new Set();
  let nextFrame = /* @__PURE__ */ new Set();
  let isProcessing = false;
  let flushNextFrame = false;
  const toKeepAlive = /* @__PURE__ */ new WeakSet();
  let latestFrameData = {
    delta: 0,
    timestamp: 0,
    isProcessing: false
  };
  function triggerCallback(callback) {
    if (toKeepAlive.has(callback)) {
      step.schedule(callback);
      runNextFrame();
    }
    callback(latestFrameData);
  }
  const step = {
    /**
     * Schedule a process to run on the next frame.
     */
    schedule: (callback, keepAlive = false, immediate = false) => {
      const addToCurrentFrame = immediate && isProcessing;
      const queue = addToCurrentFrame ? thisFrame : nextFrame;
      if (keepAlive)
        toKeepAlive.add(callback);
      if (!queue.has(callback))
        queue.add(callback);
      return callback;
    },
    /**
     * Cancel the provided callback from running on the next frame.
     */
    cancel: (callback) => {
      nextFrame.delete(callback);
      toKeepAlive.delete(callback);
    },
    /**
     * Execute all schedule callbacks.
     */
    process: (frameData2) => {
      latestFrameData = frameData2;
      if (isProcessing) {
        flushNextFrame = true;
        return;
      }
      isProcessing = true;
      [thisFrame, nextFrame] = [nextFrame, thisFrame];
      thisFrame.forEach(triggerCallback);
      thisFrame.clear();
      isProcessing = false;
      if (flushNextFrame) {
        flushNextFrame = false;
        step.process(frameData2);
      }
    }
  };
  return step;
}

// node_modules/framer-motion/dist/es/frameloop/batcher.mjs
var stepsOrder = [
  "read",
  // Read
  "resolveKeyframes",
  // Write/Read/Write/Read
  "update",
  // Compute
  "preRender",
  // Compute
  "render",
  // Write
  "postRender"
  // Compute
];
var maxElapsed = 40;
function createRenderBatcher(scheduleNextBatch, allowKeepAlive) {
  let runNextFrame = false;
  let useDefaultElapsed = true;
  const state2 = {
    delta: 0,
    timestamp: 0,
    isProcessing: false
  };
  const flagRunNextFrame = () => runNextFrame = true;
  const steps2 = stepsOrder.reduce((acc, key) => {
    acc[key] = createRenderStep(flagRunNextFrame);
    return acc;
  }, {});
  const { read, resolveKeyframes, update, preRender, render, postRender } = steps2;
  const processBatch = () => {
    const timestamp = MotionGlobalConfig.useManualTiming ? state2.timestamp : performance.now();
    runNextFrame = false;
    state2.delta = useDefaultElapsed ? 1e3 / 60 : Math.max(Math.min(timestamp - state2.timestamp, maxElapsed), 1);
    state2.timestamp = timestamp;
    state2.isProcessing = true;
    read.process(state2);
    resolveKeyframes.process(state2);
    update.process(state2);
    preRender.process(state2);
    render.process(state2);
    postRender.process(state2);
    state2.isProcessing = false;
    if (runNextFrame && allowKeepAlive) {
      useDefaultElapsed = false;
      scheduleNextBatch(processBatch);
    }
  };
  const wake = () => {
    runNextFrame = true;
    useDefaultElapsed = true;
    if (!state2.isProcessing) {
      scheduleNextBatch(processBatch);
    }
  };
  const schedule = stepsOrder.reduce((acc, key) => {
    const step = steps2[key];
    acc[key] = (process2, keepAlive = false, immediate = false) => {
      if (!runNextFrame)
        wake();
      return step.schedule(process2, keepAlive, immediate);
    };
    return acc;
  }, {});
  const cancel = (process2) => {
    for (let i = 0; i < stepsOrder.length; i++) {
      steps2[stepsOrder[i]].cancel(process2);
    }
  };
  return { schedule, cancel, state: state2, steps: steps2 };
}

// node_modules/framer-motion/dist/es/frameloop/frame.mjs
var { schedule: frame, cancel: cancelFrame, state: frameData, steps: frameSteps } = createRenderBatcher(typeof requestAnimationFrame !== "undefined" ? requestAnimationFrame : noop, true);

// node_modules/framer-motion/dist/es/utils/use-force-update.mjs
function useForceUpdate() {
  const isMounted = useIsMounted();
  const [forcedRenderCount, setForcedRenderCount] = (0, import_react13.useState)(0);
  const forceRender = (0, import_react13.useCallback)(() => {
    isMounted.current && setForcedRenderCount(forcedRenderCount + 1);
  }, [forcedRenderCount]);
  const deferredForceRender = (0, import_react13.useCallback)(() => frame.postRender(forceRender), [forceRender]);
  return [deferredForceRender, forcedRenderCount];
}

// node_modules/framer-motion/dist/es/projection/node/group.mjs
var notify = (node) => !node.isLayoutDirty && node.willUpdate(false);
function nodeGroup() {
  const nodes = /* @__PURE__ */ new Set();
  const subscriptions = /* @__PURE__ */ new WeakMap();
  const dirtyAll = () => nodes.forEach(notify);
  return {
    add: (node) => {
      nodes.add(node);
      subscriptions.set(node, node.addEventListener("willUpdate", dirtyAll));
    },
    remove: (node) => {
      nodes.delete(node);
      const unsubscribe = subscriptions.get(node);
      if (unsubscribe) {
        unsubscribe();
        subscriptions.delete(node);
      }
      dirtyAll();
    },
    dirty: dirtyAll
  };
}

// node_modules/framer-motion/dist/es/components/LayoutGroup/index.mjs
var shouldInheritGroup = (inherit) => inherit === true;
var shouldInheritId = (inherit) => shouldInheritGroup(inherit === true) || inherit === "id";
var LayoutGroup = ({ children, id: id4, inherit = true }) => {
  const layoutGroupContext = (0, import_react14.useContext)(LayoutGroupContext);
  const deprecatedLayoutGroupContext = (0, import_react14.useContext)(DeprecatedLayoutGroupContext);
  const [forceRender, key] = useForceUpdate();
  const context = (0, import_react14.useRef)(null);
  const upstreamId = layoutGroupContext.id || deprecatedLayoutGroupContext;
  if (context.current === null) {
    if (shouldInheritId(inherit) && upstreamId) {
      id4 = id4 ? upstreamId + "-" + id4 : upstreamId;
    }
    context.current = {
      id: id4,
      group: shouldInheritGroup(inherit) ? layoutGroupContext.group || nodeGroup() : nodeGroup()
    };
  }
  const memoizedContext = (0, import_react14.useMemo)(() => ({ ...context.current, forceRender }), [key]);
  return (0, import_jsx_runtime4.jsx)(LayoutGroupContext.Provider, { value: memoizedContext, children });
};

// node_modules/framer-motion/dist/es/components/LazyMotion/index.mjs
var import_jsx_runtime5 = require("react/jsx-runtime");
var import_react16 = require("react");

// node_modules/framer-motion/dist/es/context/LazyContext.mjs
var import_react15 = require("react");
var LazyContext = (0, import_react15.createContext)({ strict: false });

// node_modules/framer-motion/dist/es/motion/features/definitions.mjs
var featureProps = {
  animation: [
    "animate",
    "variants",
    "whileHover",
    "whileTap",
    "exit",
    "whileInView",
    "whileFocus",
    "whileDrag"
  ],
  exit: ["exit"],
  drag: ["drag", "dragControls"],
  focus: ["whileFocus"],
  hover: ["whileHover", "onHoverStart", "onHoverEnd"],
  tap: ["whileTap", "onTap", "onTapStart", "onTapCancel"],
  pan: ["onPan", "onPanStart", "onPanSessionStart", "onPanEnd"],
  inView: ["whileInView", "onViewportEnter", "onViewportLeave"],
  layout: ["layout", "layoutId"]
};
var featureDefinitions = {};
for (const key in featureProps) {
  featureDefinitions[key] = {
    isEnabled: (props) => featureProps[key].some((name) => !!props[name])
  };
}

// node_modules/framer-motion/dist/es/motion/features/load-features.mjs
function loadFeatures(features) {
  for (const key in features) {
    featureDefinitions[key] = {
      ...featureDefinitions[key],
      ...features[key]
    };
  }
}

// node_modules/framer-motion/dist/es/components/LazyMotion/index.mjs
function LazyMotion({ children, features, strict = false }) {
  const [, setIsLoaded] = (0, import_react16.useState)(!isLazyBundle(features));
  const loadedRenderer = (0, import_react16.useRef)(void 0);
  if (!isLazyBundle(features)) {
    const { renderer, ...loadedFeatures } = features;
    loadedRenderer.current = renderer;
    loadFeatures(loadedFeatures);
  }
  (0, import_react16.useEffect)(() => {
    if (isLazyBundle(features)) {
      features().then(({ renderer, ...loadedFeatures }) => {
        loadFeatures(loadedFeatures);
        loadedRenderer.current = renderer;
        setIsLoaded(true);
      });
    }
  }, []);
  return (0, import_jsx_runtime5.jsx)(LazyContext.Provider, { value: { renderer: loadedRenderer.current, strict }, children });
}
function isLazyBundle(features) {
  return typeof features === "function";
}

// node_modules/framer-motion/dist/es/components/MotionConfig/index.mjs
var import_jsx_runtime6 = require("react/jsx-runtime");
var import_react17 = require("react");

// node_modules/framer-motion/dist/es/motion/utils/valid-prop.mjs
var validMotionProps = /* @__PURE__ */ new Set([
  "animate",
  "exit",
  "variants",
  "initial",
  "style",
  "values",
  "variants",
  "transition",
  "transformTemplate",
  "custom",
  "inherit",
  "onBeforeLayoutMeasure",
  "onAnimationStart",
  "onAnimationComplete",
  "onUpdate",
  "onDragStart",
  "onDrag",
  "onDragEnd",
  "onMeasureDragConstraints",
  "onDirectionLock",
  "onDragTransitionEnd",
  "_dragX",
  "_dragY",
  "onHoverStart",
  "onHoverEnd",
  "onViewportEnter",
  "onViewportLeave",
  "globalTapTarget",
  "ignoreStrict",
  "viewport"
]);
function isValidMotionProp(key) {
  return key.startsWith("while") || key.startsWith("drag") && key !== "draggable" || key.startsWith("layout") || key.startsWith("onTap") || key.startsWith("onPan") || key.startsWith("onLayout") || validMotionProps.has(key);
}

// node_modules/framer-motion/dist/es/render/dom/utils/filter-props.mjs
var shouldForward = (key) => !isValidMotionProp(key);
function loadExternalIsValidProp(isValidProp) {
  if (!isValidProp)
    return;
  shouldForward = (key) => key.startsWith("on") ? !isValidMotionProp(key) : isValidProp(key);
}
try {
  loadExternalIsValidProp(require("@emotion/is-prop-valid").default);
} catch (_a) {
}
function filterProps(props, isDom, forwardMotionProps) {
  const filteredProps = {};
  for (const key in props) {
    if (key === "values" && typeof props.values === "object")
      continue;
    if (shouldForward(key) || forwardMotionProps === true && isValidMotionProp(key) || !isDom && !isValidMotionProp(key) || // If trying to use native HTML drag events, forward drag listeners
    props["draggable"] && key.startsWith("onDrag")) {
      filteredProps[key] = props[key];
    }
  }
  return filteredProps;
}

// node_modules/framer-motion/dist/es/components/MotionConfig/index.mjs
function MotionConfig({ children, isValidProp, ...config }) {
  isValidProp && loadExternalIsValidProp(isValidProp);
  config = { ...(0, import_react17.useContext)(MotionConfigContext), ...config };
  config.isStatic = useConstant(() => config.isStatic);
  const context = (0, import_react17.useMemo)(() => config, [
    JSON.stringify(config.transition),
    config.transformPagePoint,
    config.reducedMotion
  ]);
  return (0, import_jsx_runtime6.jsx)(MotionConfigContext.Provider, { value: context, children });
}

// node_modules/framer-motion/dist/es/render/components/create-proxy.mjs
function createDOMMotionComponentProxy(componentFactory) {
  if (typeof Proxy === "undefined") {
    return componentFactory;
  }
  const componentCache = /* @__PURE__ */ new Map();
  const deprecatedFactoryFunction = (...args) => {
    if (false) {
      warnOnce(false, "motion() is deprecated. Use motion.create() instead.");
    }
    return componentFactory(...args);
  };
  return new Proxy(deprecatedFactoryFunction, {
    /**
     * Called when `motion` is referenced with a prop: `motion.div`, `motion.input` etc.
     * The prop name is passed through as `key` and we can use that to generate a `motion`
     * DOM component with that name.
     */
    get: (_target, key) => {
      if (key === "create")
        return componentFactory;
      if (!componentCache.has(key)) {
        componentCache.set(key, componentFactory(key));
      }
      return componentCache.get(key);
    }
  });
}

// node_modules/framer-motion/dist/es/motion/index.mjs
var import_jsx_runtime7 = require("react/jsx-runtime");
var import_react23 = require("react");

// node_modules/framer-motion/dist/es/context/MotionContext/index.mjs
var import_react18 = require("react");
var MotionContext = (0, import_react18.createContext)({});

// node_modules/framer-motion/dist/es/context/MotionContext/create.mjs
var import_react19 = require("react");

// node_modules/framer-motion/dist/es/render/utils/is-variant-label.mjs
function isVariantLabel(v) {
  return typeof v === "string" || Array.isArray(v);
}

// node_modules/framer-motion/dist/es/animation/utils/is-animation-controls.mjs
function isAnimationControls(v) {
  return v !== null && typeof v === "object" && typeof v.start === "function";
}

// node_modules/framer-motion/dist/es/render/utils/variant-props.mjs
var variantPriorityOrder = [
  "animate",
  "whileInView",
  "whileFocus",
  "whileHover",
  "whileTap",
  "whileDrag",
  "exit"
];
var variantProps = ["initial", ...variantPriorityOrder];

// node_modules/framer-motion/dist/es/render/utils/is-controlling-variants.mjs
function isControllingVariants(props) {
  return isAnimationControls(props.animate) || variantProps.some((name) => isVariantLabel(props[name]));
}
function isVariantNode(props) {
  return Boolean(isControllingVariants(props) || props.variants);
}

// node_modules/framer-motion/dist/es/context/MotionContext/utils.mjs
function getCurrentTreeVariants(props, context) {
  if (isControllingVariants(props)) {
    const { initial, animate: animate2 } = props;
    return {
      initial: initial === false || isVariantLabel(initial) ? initial : void 0,
      animate: isVariantLabel(animate2) ? animate2 : void 0
    };
  }
  return props.inherit !== false ? context : {};
}

// node_modules/framer-motion/dist/es/context/MotionContext/create.mjs
function useCreateMotionContext(props) {
  const { initial, animate: animate2 } = getCurrentTreeVariants(props, (0, import_react19.useContext)(MotionContext));
  return (0, import_react19.useMemo)(() => ({ initial, animate: animate2 }), [variantLabelsAsDependency(initial), variantLabelsAsDependency(animate2)]);
}
function variantLabelsAsDependency(prop) {
  return Array.isArray(prop) ? prop.join(" ") : prop;
}

// node_modules/framer-motion/dist/es/motion/utils/symbol.mjs
var motionComponentSymbol = /* @__PURE__ */ Symbol.for("motionComponentSymbol");

// node_modules/framer-motion/dist/es/motion/utils/use-motion-ref.mjs
var import_react20 = require("react");

// node_modules/framer-motion/dist/es/utils/is-ref-object.mjs
function isRefObject(ref) {
  return ref && typeof ref === "object" && Object.prototype.hasOwnProperty.call(ref, "current");
}

// node_modules/framer-motion/dist/es/motion/utils/use-motion-ref.mjs
function useMotionRef(visualState, visualElement, externalRef) {
  return (0, import_react20.useCallback)(
    (instance) => {
      if (instance) {
        visualState.onMount && visualState.onMount(instance);
      }
      if (visualElement) {
        if (instance) {
          visualElement.mount(instance);
        } else {
          visualElement.unmount();
        }
      }
      if (externalRef) {
        if (typeof externalRef === "function") {
          externalRef(instance);
        } else if (isRefObject(externalRef)) {
          externalRef.current = instance;
        }
      }
    },
    /**
     * Only pass a new ref callback to React if we've received a visual element
     * factory. Otherwise we'll be mounting/remounting every time externalRef
     * or other dependencies change.
     */
    [visualElement]
  );
}

// node_modules/framer-motion/dist/es/motion/utils/use-visual-element.mjs
var import_react22 = require("react");

// node_modules/framer-motion/dist/es/render/dom/utils/camel-to-dash.mjs
var camelToDash = (str) => str.replace(/([a-z])([A-Z])/gu, "$1-$2").toLowerCase();

// node_modules/framer-motion/dist/es/animation/optimized-appear/data-id.mjs
var optimizedAppearDataId = "framerAppearId";
var optimizedAppearDataAttribute = "data-" + camelToDash(optimizedAppearDataId);

// node_modules/framer-motion/dist/es/frameloop/microtask.mjs
var { schedule: microtask, cancel: cancelMicrotask } = createRenderBatcher(queueMicrotask, false);

// node_modules/framer-motion/dist/es/context/SwitchLayoutGroupContext.mjs
var import_react21 = require("react");
var SwitchLayoutGroupContext = (0, import_react21.createContext)({});

// node_modules/framer-motion/dist/es/motion/utils/use-visual-element.mjs
function useVisualElement(Component3, visualState, props, createVisualElement, ProjectionNodeConstructor) {
  var _a, _b;
  const { visualElement: parent } = (0, import_react22.useContext)(MotionContext);
  const lazyContext = (0, import_react22.useContext)(LazyContext);
  const presenceContext = (0, import_react22.useContext)(PresenceContext);
  const reducedMotionConfig = (0, import_react22.useContext)(MotionConfigContext).reducedMotion;
  const visualElementRef = (0, import_react22.useRef)(null);
  createVisualElement = createVisualElement || lazyContext.renderer;
  if (!visualElementRef.current && createVisualElement) {
    visualElementRef.current = createVisualElement(Component3, {
      visualState,
      parent,
      props,
      presenceContext,
      blockInitialAnimation: presenceContext ? presenceContext.initial === false : false,
      reducedMotionConfig
    });
  }
  const visualElement = visualElementRef.current;
  const initialLayoutGroupConfig = (0, import_react22.useContext)(SwitchLayoutGroupContext);
  if (visualElement && !visualElement.projection && ProjectionNodeConstructor && (visualElement.type === "html" || visualElement.type === "svg")) {
    createProjectionNode(visualElementRef.current, props, ProjectionNodeConstructor, initialLayoutGroupConfig);
  }
  const isMounted = (0, import_react22.useRef)(false);
  (0, import_react22.useInsertionEffect)(() => {
    if (visualElement && isMounted.current) {
      visualElement.update(props, presenceContext);
    }
  });
  const optimisedAppearId = props[optimizedAppearDataAttribute];
  const wantsHandoff = (0, import_react22.useRef)(Boolean(optimisedAppearId) && !((_a = window.MotionHandoffIsComplete) === null || _a === void 0 ? void 0 : _a.call(window, optimisedAppearId)) && ((_b = window.MotionHasOptimisedAnimation) === null || _b === void 0 ? void 0 : _b.call(window, optimisedAppearId)));
  useIsomorphicLayoutEffect(() => {
    if (!visualElement)
      return;
    isMounted.current = true;
    window.MotionIsMounted = true;
    visualElement.updateFeatures();
    microtask.render(visualElement.render);
    if (wantsHandoff.current && visualElement.animationState) {
      visualElement.animationState.animateChanges();
    }
  });
  (0, import_react22.useEffect)(() => {
    if (!visualElement)
      return;
    if (!wantsHandoff.current && visualElement.animationState) {
      visualElement.animationState.animateChanges();
    }
    if (wantsHandoff.current) {
      queueMicrotask(() => {
        var _a2;
        (_a2 = window.MotionHandoffMarkAsComplete) === null || _a2 === void 0 ? void 0 : _a2.call(window, optimisedAppearId);
      });
      wantsHandoff.current = false;
    }
  });
  return visualElement;
}
function createProjectionNode(visualElement, props, ProjectionNodeConstructor, initialPromotionConfig) {
  const { layoutId, layout: layout2, drag: drag2, dragConstraints, layoutScroll, layoutRoot } = props;
  visualElement.projection = new ProjectionNodeConstructor(visualElement.latestValues, props["data-framer-portal-id"] ? void 0 : getClosestProjectingNode(visualElement.parent));
  visualElement.projection.setOptions({
    layoutId,
    layout: layout2,
    alwaysMeasureLayout: Boolean(drag2) || dragConstraints && isRefObject(dragConstraints),
    visualElement,
    /**
     * TODO: Update options in an effect. This could be tricky as it'll be too late
     * to update by the time layout animations run.
     * We also need to fix this safeToRemove by linking it up to the one returned by usePresence,
     * ensuring it gets called if there's no potential layout animations.
     *
     */
    animationType: typeof layout2 === "string" ? layout2 : "both",
    initialPromotionConfig,
    layoutScroll,
    layoutRoot
  });
}
function getClosestProjectingNode(visualElement) {
  if (!visualElement)
    return void 0;
  return visualElement.options.allowProjection !== false ? visualElement.projection : getClosestProjectingNode(visualElement.parent);
}

// node_modules/framer-motion/dist/es/motion/index.mjs
function createRendererMotionComponent({ preloadedFeatures, createVisualElement, useRender, useVisualState: useVisualState2, Component: Component3 }) {
  var _a, _b;
  preloadedFeatures && loadFeatures(preloadedFeatures);
  function MotionComponent(props, externalRef) {
    let MeasureLayout2;
    const configAndProps = {
      ...(0, import_react23.useContext)(MotionConfigContext),
      ...props,
      layoutId: useLayoutId(props)
    };
    const { isStatic } = configAndProps;
    const context = useCreateMotionContext(props);
    const visualState = useVisualState2(props, isStatic);
    if (!isStatic && isBrowser) {
      useStrictMode(configAndProps, preloadedFeatures);
      const layoutProjection = getProjectionFunctionality(configAndProps);
      MeasureLayout2 = layoutProjection.MeasureLayout;
      context.visualElement = useVisualElement(Component3, visualState, configAndProps, createVisualElement, layoutProjection.ProjectionNode);
    }
    return (0, import_jsx_runtime7.jsxs)(MotionContext.Provider, { value: context, children: [MeasureLayout2 && context.visualElement ? (0, import_jsx_runtime7.jsx)(MeasureLayout2, { visualElement: context.visualElement, ...configAndProps }) : null, useRender(Component3, props, useMotionRef(visualState, context.visualElement, externalRef), visualState, isStatic, context.visualElement)] });
  }
  MotionComponent.displayName = `motion.${typeof Component3 === "string" ? Component3 : `create(${(_b = (_a = Component3.displayName) !== null && _a !== void 0 ? _a : Component3.name) !== null && _b !== void 0 ? _b : ""})`}`;
  const ForwardRefMotionComponent = (0, import_react23.forwardRef)(MotionComponent);
  ForwardRefMotionComponent[motionComponentSymbol] = Component3;
  return ForwardRefMotionComponent;
}
function useLayoutId({ layoutId }) {
  const layoutGroupId = (0, import_react23.useContext)(LayoutGroupContext).id;
  return layoutGroupId && layoutId !== void 0 ? layoutGroupId + "-" + layoutId : layoutId;
}
function useStrictMode(configAndProps, preloadedFeatures) {
  const isStrict = (0, import_react23.useContext)(LazyContext).strict;
  if (false) {
    const strictMessage = "You have rendered a `motion` component within a `LazyMotion` component. This will break tree shaking. Import and render a `m` component instead.";
    configAndProps.ignoreStrict ? warning(false, strictMessage) : invariant(false, strictMessage);
  }
}
function getProjectionFunctionality(props) {
  const { drag: drag2, layout: layout2 } = featureDefinitions;
  if (!drag2 && !layout2)
    return {};
  const combined = { ...drag2, ...layout2 };
  return {
    MeasureLayout: (drag2 === null || drag2 === void 0 ? void 0 : drag2.isEnabled(props)) || (layout2 === null || layout2 === void 0 ? void 0 : layout2.isEnabled(props)) ? combined.MeasureLayout : void 0,
    ProjectionNode: combined.ProjectionNode
  };
}

// node_modules/framer-motion/dist/es/render/svg/lowercase-elements.mjs
var lowercaseSVGElements = [
  "animate",
  "circle",
  "defs",
  "desc",
  "ellipse",
  "g",
  "image",
  "line",
  "filter",
  "marker",
  "mask",
  "metadata",
  "path",
  "pattern",
  "polygon",
  "polyline",
  "rect",
  "stop",
  "switch",
  "symbol",
  "svg",
  "text",
  "tspan",
  "use",
  "view"
];

// node_modules/framer-motion/dist/es/render/dom/utils/is-svg-component.mjs
function isSVGComponent(Component3) {
  if (
    /**
     * If it's not a string, it's a custom React component. Currently we only support
     * HTML custom React components.
     */
    typeof Component3 !== "string" || /**
     * If it contains a dash, the element is a custom HTML webcomponent.
     */
    Component3.includes("-")
  ) {
    return false;
  } else if (
    /**
     * If it's in our list of lowercase SVG tags, it's an SVG component
     */
    lowercaseSVGElements.indexOf(Component3) > -1 || /**
     * If it contains a capital letter, it's an SVG component
     */
    /[A-Z]/u.test(Component3)
  ) {
    return true;
  }
  return false;
}

// node_modules/framer-motion/dist/es/motion/utils/use-visual-state.mjs
var import_react24 = require("react");

// node_modules/framer-motion/dist/es/render/utils/resolve-variants.mjs
function getValueState(visualElement) {
  const state2 = [{}, {}];
  visualElement === null || visualElement === void 0 ? void 0 : visualElement.values.forEach((value, key) => {
    state2[0][key] = value.get();
    state2[1][key] = value.getVelocity();
  });
  return state2;
}
function resolveVariantFromProps(props, definition, custom, visualElement) {
  if (typeof definition === "function") {
    const [current, velocity] = getValueState(visualElement);
    definition = definition(custom !== void 0 ? custom : props.custom, current, velocity);
  }
  if (typeof definition === "string") {
    definition = props.variants && props.variants[definition];
  }
  if (typeof definition === "function") {
    const [current, velocity] = getValueState(visualElement);
    definition = definition(custom !== void 0 ? custom : props.custom, current, velocity);
  }
  return definition;
}

// node_modules/framer-motion/dist/es/animation/utils/is-keyframes-target.mjs
var isKeyframesTarget = (v) => {
  return Array.isArray(v);
};

// node_modules/framer-motion/dist/es/utils/resolve-value.mjs
var isCustomValue = (v) => {
  return Boolean(v && typeof v === "object" && v.mix && v.toValue);
};
var resolveFinalValueInKeyframes = (v) => {
  return isKeyframesTarget(v) ? v[v.length - 1] || 0 : v;
};

// node_modules/framer-motion/dist/es/value/utils/is-motion-value.mjs
var isMotionValue = (value) => Boolean(value && value.getVelocity);

// node_modules/framer-motion/dist/es/value/utils/resolve-motion-value.mjs
function resolveMotionValue(value) {
  const unwrappedValue = isMotionValue(value) ? value.get() : value;
  return isCustomValue(unwrappedValue) ? unwrappedValue.toValue() : unwrappedValue;
}

// node_modules/framer-motion/dist/es/motion/utils/use-visual-state.mjs
function makeState({ scrapeMotionValuesFromProps: scrapeMotionValuesFromProps3, createRenderState, onUpdate }, props, context, presenceContext) {
  const state2 = {
    latestValues: makeLatestValues(props, context, presenceContext, scrapeMotionValuesFromProps3),
    renderState: createRenderState()
  };
  if (onUpdate) {
    state2.onMount = (instance) => onUpdate({ props, current: instance, ...state2 });
    state2.onUpdate = (visualElement) => onUpdate(visualElement);
  }
  return state2;
}
var makeUseVisualState = (config) => (props, isStatic) => {
  const context = (0, import_react24.useContext)(MotionContext);
  const presenceContext = (0, import_react24.useContext)(PresenceContext);
  const make = () => makeState(config, props, context, presenceContext);
  return isStatic ? make() : useConstant(make);
};
function makeLatestValues(props, context, presenceContext, scrapeMotionValues) {
  const values = {};
  const motionValues = scrapeMotionValues(props, {});
  for (const key in motionValues) {
    values[key] = resolveMotionValue(motionValues[key]);
  }
  let { initial, animate: animate2 } = props;
  const isControllingVariants$1 = isControllingVariants(props);
  const isVariantNode$1 = isVariantNode(props);
  if (context && isVariantNode$1 && !isControllingVariants$1 && props.inherit !== false) {
    if (initial === void 0)
      initial = context.initial;
    if (animate2 === void 0)
      animate2 = context.animate;
  }
  let isInitialAnimationBlocked = presenceContext ? presenceContext.initial === false : false;
  isInitialAnimationBlocked = isInitialAnimationBlocked || initial === false;
  const variantToSet = isInitialAnimationBlocked ? animate2 : initial;
  if (variantToSet && typeof variantToSet !== "boolean" && !isAnimationControls(variantToSet)) {
    const list = Array.isArray(variantToSet) ? variantToSet : [variantToSet];
    for (let i = 0; i < list.length; i++) {
      const resolved = resolveVariantFromProps(props, list[i]);
      if (resolved) {
        const { transitionEnd, transition, ...target } = resolved;
        for (const key in target) {
          let valueTarget = target[key];
          if (Array.isArray(valueTarget)) {
            const index = isInitialAnimationBlocked ? valueTarget.length - 1 : 0;
            valueTarget = valueTarget[index];
          }
          if (valueTarget !== null) {
            values[key] = valueTarget;
          }
        }
        for (const key in transitionEnd) {
          values[key] = transitionEnd[key];
        }
      }
    }
  }
  return values;
}

// node_modules/framer-motion/dist/es/render/html/utils/keys-transform.mjs
var transformPropOrder = [
  "transformPerspective",
  "x",
  "y",
  "z",
  "translateX",
  "translateY",
  "translateZ",
  "scale",
  "scaleX",
  "scaleY",
  "rotate",
  "rotateX",
  "rotateY",
  "rotateZ",
  "skew",
  "skewX",
  "skewY"
];
var transformProps = new Set(transformPropOrder);

// node_modules/framer-motion/dist/es/render/dom/utils/is-css-variable.mjs
var checkStringStartsWith = (token) => (key) => typeof key === "string" && key.startsWith(token);
var isCSSVariableName = /* @__PURE__ */ checkStringStartsWith("--");
var startsAsVariableToken = /* @__PURE__ */ checkStringStartsWith("var(--");
var isCSSVariableToken = (value) => {
  const startsWithToken = startsAsVariableToken(value);
  if (!startsWithToken)
    return false;
  return singleCssVariableRegex.test(value.split("/*")[0].trim());
};
var singleCssVariableRegex = /var\(--(?:[\w-]+\s*|[\w-]+\s*,(?:\s*[^)(\s]|\s*\((?:[^)(]|\([^)(]*\))*\))+\s*)\)$/iu;

// node_modules/framer-motion/dist/es/render/dom/value-types/get-as-type.mjs
var getValueAsType = (value, type) => {
  return type && typeof value === "number" ? type.transform(value) : value;
};

// node_modules/framer-motion/dist/es/utils/clamp.mjs
var clamp = (min, max, v) => {
  if (v > max)
    return max;
  if (v < min)
    return min;
  return v;
};

// node_modules/framer-motion/dist/es/value/types/numbers/index.mjs
var number = {
  test: (v) => typeof v === "number",
  parse: parseFloat,
  transform: (v) => v
};
var alpha = {
  ...number,
  transform: (v) => clamp(0, 1, v)
};
var scale = {
  ...number,
  default: 1
};

// node_modules/framer-motion/dist/es/value/types/numbers/units.mjs
var createUnitType = (unit) => ({
  test: (v) => typeof v === "string" && v.endsWith(unit) && v.split(" ").length === 1,
  parse: parseFloat,
  transform: (v) => `${v}${unit}`
});
var degrees = /* @__PURE__ */ createUnitType("deg");
var percent = /* @__PURE__ */ createUnitType("%");
var px = /* @__PURE__ */ createUnitType("px");
var vh = /* @__PURE__ */ createUnitType("vh");
var vw = /* @__PURE__ */ createUnitType("vw");
var progressPercentage = {
  ...percent,
  parse: (v) => percent.parse(v) / 100,
  transform: (v) => percent.transform(v * 100)
};

// node_modules/framer-motion/dist/es/render/dom/value-types/number-browser.mjs
var browserNumberValueTypes = {
  // Border props
  borderWidth: px,
  borderTopWidth: px,
  borderRightWidth: px,
  borderBottomWidth: px,
  borderLeftWidth: px,
  borderRadius: px,
  radius: px,
  borderTopLeftRadius: px,
  borderTopRightRadius: px,
  borderBottomRightRadius: px,
  borderBottomLeftRadius: px,
  // Positioning props
  width: px,
  maxWidth: px,
  height: px,
  maxHeight: px,
  top: px,
  right: px,
  bottom: px,
  left: px,
  // Spacing props
  padding: px,
  paddingTop: px,
  paddingRight: px,
  paddingBottom: px,
  paddingLeft: px,
  margin: px,
  marginTop: px,
  marginRight: px,
  marginBottom: px,
  marginLeft: px,
  // Misc
  backgroundPositionX: px,
  backgroundPositionY: px
};

// node_modules/framer-motion/dist/es/render/dom/value-types/transform.mjs
var transformValueTypes = {
  rotate: degrees,
  rotateX: degrees,
  rotateY: degrees,
  rotateZ: degrees,
  scale,
  scaleX: scale,
  scaleY: scale,
  scaleZ: scale,
  skew: degrees,
  skewX: degrees,
  skewY: degrees,
  distance: px,
  translateX: px,
  translateY: px,
  translateZ: px,
  x: px,
  y: px,
  z: px,
  perspective: px,
  transformPerspective: px,
  opacity: alpha,
  originX: progressPercentage,
  originY: progressPercentage,
  originZ: px
};

// node_modules/framer-motion/dist/es/render/dom/value-types/type-int.mjs
var int = {
  ...number,
  transform: Math.round
};

// node_modules/framer-motion/dist/es/render/dom/value-types/number.mjs
var numberValueTypes = {
  ...browserNumberValueTypes,
  ...transformValueTypes,
  zIndex: int,
  size: px,
  // SVG
  fillOpacity: alpha,
  strokeOpacity: alpha,
  numOctaves: int
};

// node_modules/framer-motion/dist/es/render/html/utils/build-transform.mjs
var translateAlias = {
  x: "translateX",
  y: "translateY",
  z: "translateZ",
  transformPerspective: "perspective"
};
var numTransforms = transformPropOrder.length;
function buildTransform(latestValues, transform2, transformTemplate) {
  let transformString = "";
  let transformIsDefault = true;
  for (let i = 0; i < numTransforms; i++) {
    const key = transformPropOrder[i];
    const value = latestValues[key];
    if (value === void 0)
      continue;
    let valueIsDefault = true;
    if (typeof value === "number") {
      valueIsDefault = value === (key.startsWith("scale") ? 1 : 0);
    } else {
      valueIsDefault = parseFloat(value) === 0;
    }
    if (!valueIsDefault || transformTemplate) {
      const valueAsType = getValueAsType(value, numberValueTypes[key]);
      if (!valueIsDefault) {
        transformIsDefault = false;
        const transformName = translateAlias[key] || key;
        transformString += `${transformName}(${valueAsType}) `;
      }
      if (transformTemplate) {
        transform2[key] = valueAsType;
      }
    }
  }
  transformString = transformString.trim();
  if (transformTemplate) {
    transformString = transformTemplate(transform2, transformIsDefault ? "" : transformString);
  } else if (transformIsDefault) {
    transformString = "none";
  }
  return transformString;
}

// node_modules/framer-motion/dist/es/render/html/utils/build-styles.mjs
function buildHTMLStyles(state2, latestValues, transformTemplate) {
  const { style, vars, transformOrigin } = state2;
  let hasTransform2 = false;
  let hasTransformOrigin = false;
  for (const key in latestValues) {
    const value = latestValues[key];
    if (transformProps.has(key)) {
      hasTransform2 = true;
      continue;
    } else if (isCSSVariableName(key)) {
      vars[key] = value;
      continue;
    } else {
      const valueAsType = getValueAsType(value, numberValueTypes[key]);
      if (key.startsWith("origin")) {
        hasTransformOrigin = true;
        transformOrigin[key] = valueAsType;
      } else {
        style[key] = valueAsType;
      }
    }
  }
  if (!latestValues.transform) {
    if (hasTransform2 || transformTemplate) {
      style.transform = buildTransform(latestValues, state2.transform, transformTemplate);
    } else if (style.transform) {
      style.transform = "none";
    }
  }
  if (hasTransformOrigin) {
    const { originX = "50%", originY = "50%", originZ = 0 } = transformOrigin;
    style.transformOrigin = `${originX} ${originY} ${originZ}`;
  }
}

// node_modules/framer-motion/dist/es/render/svg/utils/path.mjs
var dashKeys = {
  offset: "stroke-dashoffset",
  array: "stroke-dasharray"
};
var camelKeys = {
  offset: "strokeDashoffset",
  array: "strokeDasharray"
};
function buildSVGPath(attrs, length, spacing = 1, offset = 0, useDashCase = true) {
  attrs.pathLength = 1;
  const keys2 = useDashCase ? dashKeys : camelKeys;
  attrs[keys2.offset] = px.transform(-offset);
  const pathLength = px.transform(length);
  const pathSpacing = px.transform(spacing);
  attrs[keys2.array] = `${pathLength} ${pathSpacing}`;
}

// node_modules/framer-motion/dist/es/render/svg/utils/transform-origin.mjs
function calcOrigin(origin, offset, size) {
  return typeof origin === "string" ? origin : px.transform(offset + size * origin);
}
function calcSVGTransformOrigin(dimensions, originX, originY) {
  const pxOriginX = calcOrigin(originX, dimensions.x, dimensions.width);
  const pxOriginY = calcOrigin(originY, dimensions.y, dimensions.height);
  return `${pxOriginX} ${pxOriginY}`;
}

// node_modules/framer-motion/dist/es/render/svg/utils/build-attrs.mjs
function buildSVGAttrs(state2, {
  attrX,
  attrY,
  attrScale,
  originX,
  originY,
  pathLength,
  pathSpacing = 1,
  pathOffset = 0,
  // This is object creation, which we try to avoid per-frame.
  ...latest
}, isSVGTag2, transformTemplate) {
  buildHTMLStyles(state2, latest, transformTemplate);
  if (isSVGTag2) {
    if (state2.style.viewBox) {
      state2.attrs.viewBox = state2.style.viewBox;
    }
    return;
  }
  state2.attrs = state2.style;
  state2.style = {};
  const { attrs, style, dimensions } = state2;
  if (attrs.transform) {
    if (dimensions)
      style.transform = attrs.transform;
    delete attrs.transform;
  }
  if (dimensions && (originX !== void 0 || originY !== void 0 || style.transform)) {
    style.transformOrigin = calcSVGTransformOrigin(dimensions, originX !== void 0 ? originX : 0.5, originY !== void 0 ? originY : 0.5);
  }
  if (attrX !== void 0)
    attrs.x = attrX;
  if (attrY !== void 0)
    attrs.y = attrY;
  if (attrScale !== void 0)
    attrs.scale = attrScale;
  if (pathLength !== void 0) {
    buildSVGPath(attrs, pathLength, pathSpacing, pathOffset, false);
  }
}

// node_modules/framer-motion/dist/es/render/html/utils/create-render-state.mjs
var createHtmlRenderState = () => ({
  style: {},
  transform: {},
  transformOrigin: {},
  vars: {}
});

// node_modules/framer-motion/dist/es/render/svg/utils/create-render-state.mjs
var createSvgRenderState = () => ({
  ...createHtmlRenderState(),
  attrs: {}
});

// node_modules/framer-motion/dist/es/render/svg/utils/is-svg-tag.mjs
var isSVGTag = (tag) => typeof tag === "string" && tag.toLowerCase() === "svg";

// node_modules/framer-motion/dist/es/render/html/utils/render.mjs
function renderHTML(element, { style, vars }, styleProp, projection) {
  Object.assign(element.style, style, projection && projection.getProjectionStyles(styleProp));
  for (const key in vars) {
    element.style.setProperty(key, vars[key]);
  }
}

// node_modules/framer-motion/dist/es/render/svg/utils/camel-case-attrs.mjs
var camelCaseAttributes = /* @__PURE__ */ new Set([
  "baseFrequency",
  "diffuseConstant",
  "kernelMatrix",
  "kernelUnitLength",
  "keySplines",
  "keyTimes",
  "limitingConeAngle",
  "markerHeight",
  "markerWidth",
  "numOctaves",
  "targetX",
  "targetY",
  "surfaceScale",
  "specularConstant",
  "specularExponent",
  "stdDeviation",
  "tableValues",
  "viewBox",
  "gradientTransform",
  "pathLength",
  "startOffset",
  "textLength",
  "lengthAdjust"
]);

// node_modules/framer-motion/dist/es/render/svg/utils/render.mjs
function renderSVG(element, renderState, _styleProp, projection) {
  renderHTML(element, renderState, void 0, projection);
  for (const key in renderState.attrs) {
    element.setAttribute(!camelCaseAttributes.has(key) ? camelToDash(key) : key, renderState.attrs[key]);
  }
}

// node_modules/framer-motion/dist/es/projection/styles/scale-correction.mjs
var scaleCorrectors = {};
function addScaleCorrector(correctors) {
  Object.assign(scaleCorrectors, correctors);
}

// node_modules/framer-motion/dist/es/motion/utils/is-forced-motion-value.mjs
function isForcedMotionValue(key, { layout: layout2, layoutId }) {
  return transformProps.has(key) || key.startsWith("origin") || (layout2 || layoutId !== void 0) && (!!scaleCorrectors[key] || key === "opacity");
}

// node_modules/framer-motion/dist/es/render/html/utils/scrape-motion-values.mjs
function scrapeMotionValuesFromProps(props, prevProps, visualElement) {
  var _a;
  const { style } = props;
  const newValues = {};
  for (const key in style) {
    if (isMotionValue(style[key]) || prevProps.style && isMotionValue(prevProps.style[key]) || isForcedMotionValue(key, props) || ((_a = visualElement === null || visualElement === void 0 ? void 0 : visualElement.getValue(key)) === null || _a === void 0 ? void 0 : _a.liveStyle) !== void 0) {
      newValues[key] = style[key];
    }
  }
  return newValues;
}

// node_modules/framer-motion/dist/es/render/svg/utils/scrape-motion-values.mjs
function scrapeMotionValuesFromProps2(props, prevProps, visualElement) {
  const newValues = scrapeMotionValuesFromProps(props, prevProps, visualElement);
  for (const key in props) {
    if (isMotionValue(props[key]) || isMotionValue(prevProps[key])) {
      const targetKey = transformPropOrder.indexOf(key) !== -1 ? "attr" + key.charAt(0).toUpperCase() + key.substring(1) : key;
      newValues[targetKey] = props[key];
    }
  }
  return newValues;
}

// node_modules/framer-motion/dist/es/render/svg/config-motion.mjs
function updateSVGDimensions(instance, renderState) {
  try {
    renderState.dimensions = typeof instance.getBBox === "function" ? instance.getBBox() : instance.getBoundingClientRect();
  } catch (e) {
    renderState.dimensions = {
      x: 0,
      y: 0,
      width: 0,
      height: 0
    };
  }
}
var layoutProps = ["x", "y", "width", "height", "cx", "cy", "r"];
var svgMotionConfig = {
  useVisualState: makeUseVisualState({
    scrapeMotionValuesFromProps: scrapeMotionValuesFromProps2,
    createRenderState: createSvgRenderState,
    onUpdate: ({ props, prevProps, current, renderState, latestValues }) => {
      if (!current)
        return;
      let hasTransform2 = !!props.drag;
      if (!hasTransform2) {
        for (const key in latestValues) {
          if (transformProps.has(key)) {
            hasTransform2 = true;
            break;
          }
        }
      }
      if (!hasTransform2)
        return;
      let needsMeasure = !prevProps;
      if (prevProps) {
        for (let i = 0; i < layoutProps.length; i++) {
          const key = layoutProps[i];
          if (props[key] !== prevProps[key]) {
            needsMeasure = true;
          }
        }
      }
      if (!needsMeasure)
        return;
      frame.read(() => {
        updateSVGDimensions(current, renderState);
        frame.render(() => {
          buildSVGAttrs(renderState, latestValues, isSVGTag(current.tagName), props.transformTemplate);
          renderSVG(current, renderState);
        });
      });
    }
  })
};

// node_modules/framer-motion/dist/es/render/html/config-motion.mjs
var htmlMotionConfig = {
  useVisualState: makeUseVisualState({
    scrapeMotionValuesFromProps,
    createRenderState: createHtmlRenderState
  })
};

// node_modules/framer-motion/dist/es/render/dom/use-render.mjs
var import_react27 = require("react");

// node_modules/framer-motion/dist/es/render/html/use-props.mjs
var import_react25 = require("react");
function copyRawValuesOnly(target, source, props) {
  for (const key in source) {
    if (!isMotionValue(source[key]) && !isForcedMotionValue(key, props)) {
      target[key] = source[key];
    }
  }
}
function useInitialMotionValues({ transformTemplate }, visualState) {
  return (0, import_react25.useMemo)(() => {
    const state2 = createHtmlRenderState();
    buildHTMLStyles(state2, visualState, transformTemplate);
    return Object.assign({}, state2.vars, state2.style);
  }, [visualState]);
}
function useStyle(props, visualState) {
  const styleProp = props.style || {};
  const style = {};
  copyRawValuesOnly(style, styleProp, props);
  Object.assign(style, useInitialMotionValues(props, visualState));
  return style;
}
function useHTMLProps(props, visualState) {
  const htmlProps = {};
  const style = useStyle(props, visualState);
  if (props.drag && props.dragListener !== false) {
    htmlProps.draggable = false;
    style.userSelect = style.WebkitUserSelect = style.WebkitTouchCallout = "none";
    style.touchAction = props.drag === true ? "none" : `pan-${props.drag === "x" ? "y" : "x"}`;
  }
  if (props.tabIndex === void 0 && (props.onTap || props.onTapStart || props.whileTap)) {
    htmlProps.tabIndex = 0;
  }
  htmlProps.style = style;
  return htmlProps;
}

// node_modules/framer-motion/dist/es/render/svg/use-props.mjs
var import_react26 = require("react");
function useSVGProps(props, visualState, _isStatic, Component3) {
  const visualProps = (0, import_react26.useMemo)(() => {
    const state2 = createSvgRenderState();
    buildSVGAttrs(state2, visualState, isSVGTag(Component3), props.transformTemplate);
    return {
      ...state2.attrs,
      style: { ...state2.style }
    };
  }, [visualState]);
  if (props.style) {
    const rawStyles = {};
    copyRawValuesOnly(rawStyles, props.style, props);
    visualProps.style = { ...rawStyles, ...visualProps.style };
  }
  return visualProps;
}

// node_modules/framer-motion/dist/es/render/dom/use-render.mjs
function createUseRender(forwardMotionProps = false) {
  const useRender = (Component3, props, ref, { latestValues }, isStatic) => {
    const useVisualProps = isSVGComponent(Component3) ? useSVGProps : useHTMLProps;
    const visualProps = useVisualProps(props, latestValues, isStatic, Component3);
    const filteredProps = filterProps(props, typeof Component3 === "string", forwardMotionProps);
    const elementProps = Component3 !== import_react27.Fragment ? { ...filteredProps, ...visualProps, ref } : {};
    const { children } = props;
    const renderedChildren = (0, import_react27.useMemo)(() => isMotionValue(children) ? children.get() : children, [children]);
    return (0, import_react27.createElement)(Component3, {
      ...elementProps,
      children: renderedChildren
    });
  };
  return useRender;
}

// node_modules/framer-motion/dist/es/render/components/create-factory.mjs
function createMotionComponentFactory(preloadedFeatures, createVisualElement) {
  return function createMotionComponent2(Component3, { forwardMotionProps } = { forwardMotionProps: false }) {
    const baseConfig = isSVGComponent(Component3) ? svgMotionConfig : htmlMotionConfig;
    const config = {
      ...baseConfig,
      preloadedFeatures,
      useRender: createUseRender(forwardMotionProps),
      createVisualElement,
      Component: Component3
    };
    return createRendererMotionComponent(config);
  };
}

// node_modules/framer-motion/dist/es/render/components/m/create.mjs
var createMinimalMotionComponent = /* @__PURE__ */ createMotionComponentFactory();

// node_modules/framer-motion/dist/es/render/components/m/proxy.mjs
var m = /* @__PURE__ */ createDOMMotionComponentProxy(createMinimalMotionComponent);

// node_modules/framer-motion/dist/es/utils/shallow-compare.mjs
function shallowCompare(next, prev) {
  if (!Array.isArray(prev))
    return false;
  const prevLength = prev.length;
  if (prevLength !== next.length)
    return false;
  for (let i = 0; i < prevLength; i++) {
    if (prev[i] !== next[i])
      return false;
  }
  return true;
}

// node_modules/framer-motion/dist/es/render/utils/resolve-dynamic-variants.mjs
function resolveVariant(visualElement, definition, custom) {
  const props = visualElement.getProps();
  return resolveVariantFromProps(props, definition, custom !== void 0 ? custom : props.custom, visualElement);
}

// node_modules/motion-dom/dist/es/utils/supports/scroll-timeline.mjs
var supportsScrollTimeline = memo(() => window.ScrollTimeline !== void 0);

// node_modules/motion-dom/dist/es/animation/controls/BaseGroup.mjs
var BaseGroupPlaybackControls = class {
  constructor(animations2) {
    this.stop = () => this.runAll("stop");
    this.animations = animations2.filter(Boolean);
  }
  get finished() {
    return Promise.all(this.animations.map((animation) => "finished" in animation ? animation.finished : animation));
  }
  /**
   * TODO: Filter out cancelled or stopped animations before returning
   */
  getAll(propName) {
    return this.animations[0][propName];
  }
  setAll(propName, newValue) {
    for (let i = 0; i < this.animations.length; i++) {
      this.animations[i][propName] = newValue;
    }
  }
  attachTimeline(timeline, fallback) {
    const subscriptions = this.animations.map((animation) => {
      if (supportsScrollTimeline() && animation.attachTimeline) {
        return animation.attachTimeline(timeline);
      } else if (typeof fallback === "function") {
        return fallback(animation);
      }
    });
    return () => {
      subscriptions.forEach((cancel, i) => {
        cancel && cancel();
        this.animations[i].stop();
      });
    };
  }
  get time() {
    return this.getAll("time");
  }
  set time(time2) {
    this.setAll("time", time2);
  }
  get speed() {
    return this.getAll("speed");
  }
  set speed(speed) {
    this.setAll("speed", speed);
  }
  get startTime() {
    return this.getAll("startTime");
  }
  get duration() {
    let max = 0;
    for (let i = 0; i < this.animations.length; i++) {
      max = Math.max(max, this.animations[i].duration);
    }
    return max;
  }
  runAll(methodName) {
    this.animations.forEach((controls) => controls[methodName]());
  }
  flatten() {
    this.runAll("flatten");
  }
  play() {
    this.runAll("play");
  }
  pause() {
    this.runAll("pause");
  }
  cancel() {
    this.runAll("cancel");
  }
  complete() {
    this.runAll("complete");
  }
};

// node_modules/motion-dom/dist/es/animation/controls/Group.mjs
var GroupPlaybackControls = class extends BaseGroupPlaybackControls {
  then(onResolve, onReject) {
    return Promise.all(this.animations).then(onResolve).catch(onReject);
  }
};

// node_modules/motion-dom/dist/es/animation/utils/get-value-transition.mjs
function getValueTransition(transition, key) {
  return transition ? transition[key] || transition["default"] || transition : void 0;
}

// node_modules/motion-dom/dist/es/animation/generators/utils/calc-duration.mjs
var maxGeneratorDuration = 2e4;
function calcGeneratorDuration(generator) {
  let duration = 0;
  const timeStep = 50;
  let state2 = generator.next(duration);
  while (!state2.done && duration < maxGeneratorDuration) {
    duration += timeStep;
    state2 = generator.next(duration);
  }
  return duration >= maxGeneratorDuration ? Infinity : duration;
}

// node_modules/motion-dom/dist/es/animation/generators/utils/create-generator-easing.mjs
function createGeneratorEasing(options, scale2 = 100, createGenerator) {
  const generator = createGenerator({ ...options, keyframes: [0, scale2] });
  const duration = Math.min(calcGeneratorDuration(generator), maxGeneratorDuration);
  return {
    type: "keyframes",
    ease: (progress2) => {
      return generator.next(duration * progress2).value / scale2;
    },
    duration: millisecondsToSeconds(duration)
  };
}

// node_modules/motion-dom/dist/es/animation/generators/utils/is-generator.mjs
function isGenerator(type) {
  return typeof type === "function";
}

// node_modules/motion-dom/dist/es/animation/waapi/utils/attach-timeline.mjs
function attachTimeline(animation, timeline) {
  animation.timeline = timeline;
  animation.onfinish = null;
}

// node_modules/motion-dom/dist/es/animation/waapi/NativeAnimationControls.mjs
var NativeAnimationControls = class {
  constructor(animation) {
    this.animation = animation;
  }
  get duration() {
    var _a, _b, _c;
    const durationInMs = ((_b = (_a = this.animation) === null || _a === void 0 ? void 0 : _a.effect) === null || _b === void 0 ? void 0 : _b.getComputedTiming().duration) || ((_c = this.options) === null || _c === void 0 ? void 0 : _c.duration) || 300;
    return millisecondsToSeconds(Number(durationInMs));
  }
  get time() {
    var _a;
    if (this.animation) {
      return millisecondsToSeconds(((_a = this.animation) === null || _a === void 0 ? void 0 : _a.currentTime) || 0);
    }
    return 0;
  }
  set time(newTime) {
    if (this.animation) {
      this.animation.currentTime = secondsToMilliseconds(newTime);
    }
  }
  get speed() {
    return this.animation ? this.animation.playbackRate : 1;
  }
  set speed(newSpeed) {
    if (this.animation) {
      this.animation.playbackRate = newSpeed;
    }
  }
  get state() {
    return this.animation ? this.animation.playState : "finished";
  }
  get startTime() {
    return this.animation ? this.animation.startTime : null;
  }
  get finished() {
    return this.animation ? this.animation.finished : Promise.resolve();
  }
  play() {
    this.animation && this.animation.play();
  }
  pause() {
    this.animation && this.animation.pause();
  }
  stop() {
    if (!this.animation || this.state === "idle" || this.state === "finished") {
      return;
    }
    if (this.animation.commitStyles) {
      this.animation.commitStyles();
    }
    this.cancel();
  }
  flatten() {
    var _a;
    if (!this.animation)
      return;
    (_a = this.animation.effect) === null || _a === void 0 ? void 0 : _a.updateTiming({ easing: "linear" });
  }
  attachTimeline(timeline) {
    if (this.animation)
      attachTimeline(this.animation, timeline);
    return noop;
  }
  complete() {
    this.animation && this.animation.finish();
  }
  cancel() {
    try {
      this.animation && this.animation.cancel();
    } catch (e) {
    }
  }
};

// node_modules/motion-dom/dist/es/utils/is-bezier-definition.mjs
var isBezierDefinition = (easing) => Array.isArray(easing) && typeof easing[0] === "number";

// node_modules/motion-dom/dist/es/utils/supports/flags.mjs
var supportsFlags = {
  linearEasing: void 0
};

// node_modules/motion-dom/dist/es/utils/supports/memo.mjs
function memoSupports(callback, supportsFlag) {
  const memoized = memo(callback);
  return () => {
    var _a;
    return (_a = supportsFlags[supportsFlag]) !== null && _a !== void 0 ? _a : memoized();
  };
}

// node_modules/motion-dom/dist/es/utils/supports/linear-easing.mjs
var supportsLinearEasing = /* @__PURE__ */ memoSupports(() => {
  try {
    document.createElement("div").animate({ opacity: 0 }, { easing: "linear(0, 1)" });
  } catch (e) {
    return false;
  }
  return true;
}, "linearEasing");

// node_modules/motion-dom/dist/es/animation/waapi/utils/linear.mjs
var generateLinearEasing = (easing, duration, resolution = 10) => {
  let points = "";
  const numPoints = Math.max(Math.round(duration / resolution), 2);
  for (let i = 0; i < numPoints; i++) {
    points += easing(progress(0, numPoints - 1, i)) + ", ";
  }
  return `linear(${points.substring(0, points.length - 2)})`;
};

// node_modules/motion-dom/dist/es/animation/waapi/utils/easing.mjs
function isWaapiSupportedEasing(easing) {
  return Boolean(typeof easing === "function" && supportsLinearEasing() || !easing || typeof easing === "string" && (easing in supportedWaapiEasing || supportsLinearEasing()) || isBezierDefinition(easing) || Array.isArray(easing) && easing.every(isWaapiSupportedEasing));
}
var cubicBezierAsString = ([a, b, c, d]) => `cubic-bezier(${a}, ${b}, ${c}, ${d})`;
var supportedWaapiEasing = {
  linear: "linear",
  ease: "ease",
  easeIn: "ease-in",
  easeOut: "ease-out",
  easeInOut: "ease-in-out",
  circIn: /* @__PURE__ */ cubicBezierAsString([0, 0.65, 0.55, 1]),
  circOut: /* @__PURE__ */ cubicBezierAsString([0.55, 0, 1, 0.45]),
  backIn: /* @__PURE__ */ cubicBezierAsString([0.31, 0.01, 0.66, -0.59]),
  backOut: /* @__PURE__ */ cubicBezierAsString([0.33, 1.53, 0.69, 0.99])
};
function mapEasingToNativeEasing(easing, duration) {
  if (!easing) {
    return void 0;
  } else if (typeof easing === "function" && supportsLinearEasing()) {
    return generateLinearEasing(easing, duration);
  } else if (isBezierDefinition(easing)) {
    return cubicBezierAsString(easing);
  } else if (Array.isArray(easing)) {
    return easing.map((segmentEasing) => mapEasingToNativeEasing(segmentEasing, duration) || supportedWaapiEasing.easeOut);
  } else {
    return supportedWaapiEasing[easing];
  }
}

// node_modules/motion-dom/dist/es/gestures/drag/state/is-active.mjs
var isDragging = {
  x: false,
  y: false
};
function isDragActive() {
  return isDragging.x || isDragging.y;
}

// node_modules/motion-dom/dist/es/utils/resolve-elements.mjs
function resolveElements(elementOrSelector, scope, selectorCache) {
  var _a;
  if (elementOrSelector instanceof Element) {
    return [elementOrSelector];
  } else if (typeof elementOrSelector === "string") {
    let root = document;
    if (scope) {
      root = scope.current;
    }
    const elements = (_a = selectorCache === null || selectorCache === void 0 ? void 0 : selectorCache[elementOrSelector]) !== null && _a !== void 0 ? _a : root.querySelectorAll(elementOrSelector);
    return elements ? Array.from(elements) : [];
  }
  return Array.from(elementOrSelector);
}

// node_modules/motion-dom/dist/es/gestures/utils/setup.mjs
function setupGesture(elementOrSelector, options) {
  const elements = resolveElements(elementOrSelector);
  const gestureAbortController = new AbortController();
  const eventOptions = {
    passive: true,
    ...options,
    signal: gestureAbortController.signal
  };
  const cancel = () => gestureAbortController.abort();
  return [elements, eventOptions, cancel];
}

// node_modules/motion-dom/dist/es/gestures/hover.mjs
function filterEvents(callback) {
  return (event) => {
    if (event.pointerType === "touch" || isDragActive())
      return;
    callback(event);
  };
}
function hover(elementOrSelector, onHoverStart, options = {}) {
  const [elements, eventOptions, cancel] = setupGesture(elementOrSelector, options);
  const onPointerEnter = filterEvents((enterEvent) => {
    const { target } = enterEvent;
    const onHoverEnd = onHoverStart(enterEvent);
    if (typeof onHoverEnd !== "function" || !target)
      return;
    const onPointerLeave = filterEvents((leaveEvent) => {
      onHoverEnd(leaveEvent);
      target.removeEventListener("pointerleave", onPointerLeave);
    });
    target.addEventListener("pointerleave", onPointerLeave, eventOptions);
  });
  elements.forEach((element) => {
    element.addEventListener("pointerenter", onPointerEnter, eventOptions);
  });
  return cancel;
}

// node_modules/motion-dom/dist/es/gestures/utils/is-node-or-child.mjs
var isNodeOrChild = (parent, child) => {
  if (!child) {
    return false;
  } else if (parent === child) {
    return true;
  } else {
    return isNodeOrChild(parent, child.parentElement);
  }
};

// node_modules/motion-dom/dist/es/gestures/utils/is-primary-pointer.mjs
var isPrimaryPointer = (event) => {
  if (event.pointerType === "mouse") {
    return typeof event.button !== "number" || event.button <= 0;
  } else {
    return event.isPrimary !== false;
  }
};

// node_modules/motion-dom/dist/es/gestures/press/utils/is-keyboard-accessible.mjs
var focusableElements = /* @__PURE__ */ new Set([
  "BUTTON",
  "INPUT",
  "SELECT",
  "TEXTAREA",
  "A"
]);
function isElementKeyboardAccessible(element) {
  return focusableElements.has(element.tagName) || element.tabIndex !== -1;
}

// node_modules/motion-dom/dist/es/gestures/press/utils/state.mjs
var isPressing = /* @__PURE__ */ new WeakSet();

// node_modules/motion-dom/dist/es/gestures/press/utils/keyboard.mjs
function filterEvents2(callback) {
  return (event) => {
    if (event.key !== "Enter")
      return;
    callback(event);
  };
}
function firePointerEvent(target, type) {
  target.dispatchEvent(new PointerEvent("pointer" + type, { isPrimary: true, bubbles: true }));
}
var enableKeyboardPress = (focusEvent, eventOptions) => {
  const element = focusEvent.currentTarget;
  if (!element)
    return;
  const handleKeydown = filterEvents2(() => {
    if (isPressing.has(element))
      return;
    firePointerEvent(element, "down");
    const handleKeyup = filterEvents2(() => {
      firePointerEvent(element, "up");
    });
    const handleBlur = () => firePointerEvent(element, "cancel");
    element.addEventListener("keyup", handleKeyup, eventOptions);
    element.addEventListener("blur", handleBlur, eventOptions);
  });
  element.addEventListener("keydown", handleKeydown, eventOptions);
  element.addEventListener("blur", () => element.removeEventListener("keydown", handleKeydown), eventOptions);
};

// node_modules/motion-dom/dist/es/gestures/press/index.mjs
function isValidPressEvent(event) {
  return isPrimaryPointer(event) && !isDragActive();
}
function press(elementOrSelector, onPressStart, options = {}) {
  const [elements, eventOptions, cancelEvents] = setupGesture(elementOrSelector, options);
  const startPress = (startEvent) => {
    const element = startEvent.currentTarget;
    if (!isValidPressEvent(startEvent) || isPressing.has(element))
      return;
    isPressing.add(element);
    const onPressEnd = onPressStart(startEvent);
    const onPointerEnd = (endEvent, success) => {
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      if (!isValidPressEvent(endEvent) || !isPressing.has(element)) {
        return;
      }
      isPressing.delete(element);
      if (typeof onPressEnd === "function") {
        onPressEnd(endEvent, { success });
      }
    };
    const onPointerUp = (upEvent) => {
      onPointerEnd(upEvent, options.useGlobalTarget || isNodeOrChild(element, upEvent.target));
    };
    const onPointerCancel = (cancelEvent) => {
      onPointerEnd(cancelEvent, false);
    };
    window.addEventListener("pointerup", onPointerUp, eventOptions);
    window.addEventListener("pointercancel", onPointerCancel, eventOptions);
  };
  elements.forEach((element) => {
    if (!isElementKeyboardAccessible(element) && element.getAttribute("tabindex") === null) {
      element.tabIndex = 0;
    }
    const target = options.useGlobalTarget ? window : element;
    target.addEventListener("pointerdown", startPress, eventOptions);
    element.addEventListener("focus", (event) => enableKeyboardPress(event, eventOptions), eventOptions);
  });
  return cancelEvents;
}

// node_modules/motion-dom/dist/es/gestures/drag/state/set-active.mjs
function setDragLock(axis) {
  if (axis === "x" || axis === "y") {
    if (isDragging[axis]) {
      return null;
    } else {
      isDragging[axis] = true;
      return () => {
        isDragging[axis] = false;
      };
    }
  } else {
    if (isDragging.x || isDragging.y) {
      return null;
    } else {
      isDragging.x = isDragging.y = true;
      return () => {
        isDragging.x = isDragging.y = false;
      };
    }
  }
}

// node_modules/framer-motion/dist/es/render/html/utils/keys-position.mjs
var positionalKeys = /* @__PURE__ */ new Set([
  "width",
  "height",
  "top",
  "left",
  "right",
  "bottom",
  ...transformPropOrder
]);

// node_modules/framer-motion/dist/es/frameloop/sync-time.mjs
var now;
function clearTime() {
  now = void 0;
}
var time = {
  now: () => {
    if (now === void 0) {
      time.set(frameData.isProcessing || MotionGlobalConfig.useManualTiming ? frameData.timestamp : performance.now());
    }
    return now;
  },
  set: (newTime) => {
    now = newTime;
    queueMicrotask(clearTime);
  }
};

// node_modules/framer-motion/dist/es/utils/array.mjs
function addUniqueItem(arr, item) {
  if (arr.indexOf(item) === -1)
    arr.push(item);
}
function removeItem(arr, item) {
  const index = arr.indexOf(item);
  if (index > -1)
    arr.splice(index, 1);
}
function moveItem([...arr], fromIndex, toIndex) {
  const startIndex = fromIndex < 0 ? arr.length + fromIndex : fromIndex;
  if (startIndex >= 0 && startIndex < arr.length) {
    const endIndex = toIndex < 0 ? arr.length + toIndex : toIndex;
    const [item] = arr.splice(fromIndex, 1);
    arr.splice(endIndex, 0, item);
  }
  return arr;
}

// node_modules/framer-motion/dist/es/utils/subscription-manager.mjs
var SubscriptionManager = class {
  constructor() {
    this.subscriptions = [];
  }
  add(handler) {
    addUniqueItem(this.subscriptions, handler);
    return () => removeItem(this.subscriptions, handler);
  }
  notify(a, b, c) {
    const numSubscriptions = this.subscriptions.length;
    if (!numSubscriptions)
      return;
    if (numSubscriptions === 1) {
      this.subscriptions[0](a, b, c);
    } else {
      for (let i = 0; i < numSubscriptions; i++) {
        const handler = this.subscriptions[i];
        handler && handler(a, b, c);
      }
    }
  }
  getSize() {
    return this.subscriptions.length;
  }
  clear() {
    this.subscriptions.length = 0;
  }
};

// node_modules/framer-motion/dist/es/utils/velocity-per-second.mjs
function velocityPerSecond(velocity, frameDuration) {
  return frameDuration ? velocity * (1e3 / frameDuration) : 0;
}

// node_modules/framer-motion/dist/es/value/index.mjs
var MAX_VELOCITY_DELTA = 30;
var isFloat = (value) => {
  return !isNaN(parseFloat(value));
};
var collectMotionValues = {
  current: void 0
};
var MotionValue = class {
  /**
   * @param init - The initiating value
   * @param config - Optional configuration options
   *
   * -  `transformer`: A function to transform incoming values with.
   *
   * @internal
   */
  constructor(init, options = {}) {
    this.version = "11.18.2";
    this.canTrackVelocity = null;
    this.events = {};
    this.updateAndNotify = (v, render = true) => {
      const currentTime = time.now();
      if (this.updatedAt !== currentTime) {
        this.setPrevFrameValue();
      }
      this.prev = this.current;
      this.setCurrent(v);
      if (this.current !== this.prev && this.events.change) {
        this.events.change.notify(this.current);
      }
      if (render && this.events.renderRequest) {
        this.events.renderRequest.notify(this.current);
      }
    };
    this.hasAnimated = false;
    this.setCurrent(init);
    this.owner = options.owner;
  }
  setCurrent(current) {
    this.current = current;
    this.updatedAt = time.now();
    if (this.canTrackVelocity === null && current !== void 0) {
      this.canTrackVelocity = isFloat(this.current);
    }
  }
  setPrevFrameValue(prevFrameValue = this.current) {
    this.prevFrameValue = prevFrameValue;
    this.prevUpdatedAt = this.updatedAt;
  }
  /**
   * Adds a function that will be notified when the `MotionValue` is updated.
   *
   * It returns a function that, when called, will cancel the subscription.
   *
   * When calling `onChange` inside a React component, it should be wrapped with the
   * `useEffect` hook. As it returns an unsubscribe function, this should be returned
   * from the `useEffect` function to ensure you don't add duplicate subscribers..
   *
   * ```jsx
   * export const MyComponent = () => {
   *   const x = useMotionValue(0)
   *   const y = useMotionValue(0)
   *   const opacity = useMotionValue(1)
   *
   *   useEffect(() => {
   *     function updateOpacity() {
   *       const maxXY = Math.max(x.get(), y.get())
   *       const newOpacity = transform(maxXY, [0, 100], [1, 0])
   *       opacity.set(newOpacity)
   *     }
   *
   *     const unsubscribeX = x.on("change", updateOpacity)
   *     const unsubscribeY = y.on("change", updateOpacity)
   *
   *     return () => {
   *       unsubscribeX()
   *       unsubscribeY()
   *     }
   *   }, [])
   *
   *   return <motion.div style={{ x }} />
   * }
   * ```
   *
   * @param subscriber - A function that receives the latest value.
   * @returns A function that, when called, will cancel this subscription.
   *
   * @deprecated
   */
  onChange(subscription) {
    if (false) {
      warnOnce(false, `value.onChange(callback) is deprecated. Switch to value.on("change", callback).`);
    }
    return this.on("change", subscription);
  }
  on(eventName, callback) {
    if (!this.events[eventName]) {
      this.events[eventName] = new SubscriptionManager();
    }
    const unsubscribe = this.events[eventName].add(callback);
    if (eventName === "change") {
      return () => {
        unsubscribe();
        frame.read(() => {
          if (!this.events.change.getSize()) {
            this.stop();
          }
        });
      };
    }
    return unsubscribe;
  }
  clearListeners() {
    for (const eventManagers in this.events) {
      this.events[eventManagers].clear();
    }
  }
  /**
   * Attaches a passive effect to the `MotionValue`.
   *
   * @internal
   */
  attach(passiveEffect, stopPassiveEffect) {
    this.passiveEffect = passiveEffect;
    this.stopPassiveEffect = stopPassiveEffect;
  }
  /**
   * Sets the state of the `MotionValue`.
   *
   * @remarks
   *
   * ```jsx
   * const x = useMotionValue(0)
   * x.set(10)
   * ```
   *
   * @param latest - Latest value to set.
   * @param render - Whether to notify render subscribers. Defaults to `true`
   *
   * @public
   */
  set(v, render = true) {
    if (!render || !this.passiveEffect) {
      this.updateAndNotify(v, render);
    } else {
      this.passiveEffect(v, this.updateAndNotify);
    }
  }
  setWithVelocity(prev, current, delta) {
    this.set(current);
    this.prev = void 0;
    this.prevFrameValue = prev;
    this.prevUpdatedAt = this.updatedAt - delta;
  }
  /**
   * Set the state of the `MotionValue`, stopping any active animations,
   * effects, and resets velocity to `0`.
   */
  jump(v, endAnimation = true) {
    this.updateAndNotify(v);
    this.prev = v;
    this.prevUpdatedAt = this.prevFrameValue = void 0;
    endAnimation && this.stop();
    if (this.stopPassiveEffect)
      this.stopPassiveEffect();
  }
  /**
   * Returns the latest state of `MotionValue`
   *
   * @returns - The latest state of `MotionValue`
   *
   * @public
   */
  get() {
    if (collectMotionValues.current) {
      collectMotionValues.current.push(this);
    }
    return this.current;
  }
  /**
   * @public
   */
  getPrevious() {
    return this.prev;
  }
  /**
   * Returns the latest velocity of `MotionValue`
   *
   * @returns - The latest velocity of `MotionValue`. Returns `0` if the state is non-numerical.
   *
   * @public
   */
  getVelocity() {
    const currentTime = time.now();
    if (!this.canTrackVelocity || this.prevFrameValue === void 0 || currentTime - this.updatedAt > MAX_VELOCITY_DELTA) {
      return 0;
    }
    const delta = Math.min(this.updatedAt - this.prevUpdatedAt, MAX_VELOCITY_DELTA);
    return velocityPerSecond(parseFloat(this.current) - parseFloat(this.prevFrameValue), delta);
  }
  /**
   * Registers a new animation to control this `MotionValue`. Only one
   * animation can drive a `MotionValue` at one time.
   *
   * ```jsx
   * value.start()
   * ```
   *
   * @param animation - A function that starts the provided animation
   *
   * @internal
   */
  start(startAnimation) {
    this.stop();
    return new Promise((resolve) => {
      this.hasAnimated = true;
      this.animation = startAnimation(resolve);
      if (this.events.animationStart) {
        this.events.animationStart.notify();
      }
    }).then(() => {
      if (this.events.animationComplete) {
        this.events.animationComplete.notify();
      }
      this.clearAnimation();
    });
  }
  /**
   * Stop the currently active animation.
   *
   * @public
   */
  stop() {
    if (this.animation) {
      this.animation.stop();
      if (this.events.animationCancel) {
        this.events.animationCancel.notify();
      }
    }
    this.clearAnimation();
  }
  /**
   * Returns `true` if this value is currently animating.
   *
   * @public
   */
  isAnimating() {
    return !!this.animation;
  }
  clearAnimation() {
    delete this.animation;
  }
  /**
   * Destroy and clean up subscribers to this `MotionValue`.
   *
   * The `MotionValue` hooks like `useMotionValue` and `useTransform` automatically
   * handle the lifecycle of the returned `MotionValue`, so this method is only necessary if you've manually
   * created a `MotionValue` via the `motionValue` function.
   *
   * @public
   */
  destroy() {
    this.clearListeners();
    this.stop();
    if (this.stopPassiveEffect) {
      this.stopPassiveEffect();
    }
  }
};
function motionValue(init, options) {
  return new MotionValue(init, options);
}

// node_modules/framer-motion/dist/es/render/utils/setters.mjs
function setMotionValue(visualElement, key, value) {
  if (visualElement.hasValue(key)) {
    visualElement.getValue(key).set(value);
  } else {
    visualElement.addValue(key, motionValue(value));
  }
}
function setTarget(visualElement, definition) {
  const resolved = resolveVariant(visualElement, definition);
  let { transitionEnd = {}, transition = {}, ...target } = resolved || {};
  target = { ...target, ...transitionEnd };
  for (const key in target) {
    const value = resolveFinalValueInKeyframes(target[key]);
    setMotionValue(visualElement, key, value);
  }
}

// node_modules/framer-motion/dist/es/value/use-will-change/is.mjs
function isWillChangeMotionValue(value) {
  return Boolean(isMotionValue(value) && value.add);
}

// node_modules/framer-motion/dist/es/value/use-will-change/add-will-change.mjs
function addValueToWillChange(visualElement, key) {
  const willChange = visualElement.getValue("willChange");
  if (isWillChangeMotionValue(willChange)) {
    return willChange.add(key);
  }
}

// node_modules/framer-motion/dist/es/animation/optimized-appear/get-appear-id.mjs
function getOptimisedAppearId(visualElement) {
  return visualElement.props[optimizedAppearDataAttribute];
}

// node_modules/framer-motion/dist/es/utils/use-instant-transition-state.mjs
var instantAnimationState = {
  current: false
};

// node_modules/framer-motion/dist/es/easing/cubic-bezier.mjs
var calcBezier = (t, a1, a2) => (((1 - 3 * a2 + 3 * a1) * t + (3 * a2 - 6 * a1)) * t + 3 * a1) * t;
var subdivisionPrecision = 1e-7;
var subdivisionMaxIterations = 12;
function binarySubdivide(x, lowerBound, upperBound, mX1, mX2) {
  let currentX;
  let currentT;
  let i = 0;
  do {
    currentT = lowerBound + (upperBound - lowerBound) / 2;
    currentX = calcBezier(currentT, mX1, mX2) - x;
    if (currentX > 0) {
      upperBound = currentT;
    } else {
      lowerBound = currentT;
    }
  } while (Math.abs(currentX) > subdivisionPrecision && ++i < subdivisionMaxIterations);
  return currentT;
}
function cubicBezier(mX1, mY1, mX2, mY2) {
  if (mX1 === mY1 && mX2 === mY2)
    return noop;
  const getTForX = (aX) => binarySubdivide(aX, 0, 1, mX1, mX2);
  return (t) => t === 0 || t === 1 ? t : calcBezier(getTForX(t), mY1, mY2);
}

// node_modules/framer-motion/dist/es/easing/modifiers/mirror.mjs
var mirrorEasing = (easing) => (p) => p <= 0.5 ? easing(2 * p) / 2 : (2 - easing(2 * (1 - p))) / 2;

// node_modules/framer-motion/dist/es/easing/modifiers/reverse.mjs
var reverseEasing = (easing) => (p) => 1 - easing(1 - p);

// node_modules/framer-motion/dist/es/easing/back.mjs
var backOut = /* @__PURE__ */ cubicBezier(0.33, 1.53, 0.69, 0.99);
var backIn = /* @__PURE__ */ reverseEasing(backOut);
var backInOut = /* @__PURE__ */ mirrorEasing(backIn);

// node_modules/framer-motion/dist/es/easing/anticipate.mjs
var anticipate = (p) => (p *= 2) < 1 ? 0.5 * backIn(p) : 0.5 * (2 - Math.pow(2, -10 * (p - 1)));

// node_modules/framer-motion/dist/es/easing/circ.mjs
var circIn = (p) => 1 - Math.sin(Math.acos(p));
var circOut = reverseEasing(circIn);
var circInOut = mirrorEasing(circIn);

// node_modules/framer-motion/dist/es/utils/is-zero-value-string.mjs
var isZeroValueString = (v) => /^0[^.\s]+$/u.test(v);

// node_modules/framer-motion/dist/es/animation/utils/is-none.mjs
function isNone(value) {
  if (typeof value === "number") {
    return value === 0;
  } else if (value !== null) {
    return value === "none" || value === "0" || isZeroValueString(value);
  } else {
    return true;
  }
}

// node_modules/framer-motion/dist/es/value/types/utils/sanitize.mjs
var sanitize = (v) => Math.round(v * 1e5) / 1e5;

// node_modules/framer-motion/dist/es/value/types/utils/float-regex.mjs
var floatRegex = /-?(?:\d+(?:\.\d+)?|\.\d+)/gu;

// node_modules/framer-motion/dist/es/value/types/utils/is-nullish.mjs
function isNullish(v) {
  return v == null;
}

// node_modules/framer-motion/dist/es/value/types/utils/single-color-regex.mjs
var singleColorRegex = /^(?:#[\da-f]{3,8}|(?:rgb|hsl)a?\((?:-?[\d.]+%?[,\s]+){2}-?[\d.]+%?\s*(?:[,/]\s*)?(?:\b\d+(?:\.\d+)?|\.\d+)?%?\))$/iu;

// node_modules/framer-motion/dist/es/value/types/color/utils.mjs
var isColorString = (type, testProp) => (v) => {
  return Boolean(typeof v === "string" && singleColorRegex.test(v) && v.startsWith(type) || testProp && !isNullish(v) && Object.prototype.hasOwnProperty.call(v, testProp));
};
var splitColor = (aName, bName, cName) => (v) => {
  if (typeof v !== "string")
    return v;
  const [a, b, c, alpha2] = v.match(floatRegex);
  return {
    [aName]: parseFloat(a),
    [bName]: parseFloat(b),
    [cName]: parseFloat(c),
    alpha: alpha2 !== void 0 ? parseFloat(alpha2) : 1
  };
};

// node_modules/framer-motion/dist/es/value/types/color/rgba.mjs
var clampRgbUnit = (v) => clamp(0, 255, v);
var rgbUnit = {
  ...number,
  transform: (v) => Math.round(clampRgbUnit(v))
};
var rgba = {
  test: /* @__PURE__ */ isColorString("rgb", "red"),
  parse: /* @__PURE__ */ splitColor("red", "green", "blue"),
  transform: ({ red, green, blue, alpha: alpha$1 = 1 }) => "rgba(" + rgbUnit.transform(red) + ", " + rgbUnit.transform(green) + ", " + rgbUnit.transform(blue) + ", " + sanitize(alpha.transform(alpha$1)) + ")"
};

// node_modules/framer-motion/dist/es/value/types/color/hex.mjs
function parseHex(v) {
  let r = "";
  let g = "";
  let b = "";
  let a = "";
  if (v.length > 5) {
    r = v.substring(1, 3);
    g = v.substring(3, 5);
    b = v.substring(5, 7);
    a = v.substring(7, 9);
  } else {
    r = v.substring(1, 2);
    g = v.substring(2, 3);
    b = v.substring(3, 4);
    a = v.substring(4, 5);
    r += r;
    g += g;
    b += b;
    a += a;
  }
  return {
    red: parseInt(r, 16),
    green: parseInt(g, 16),
    blue: parseInt(b, 16),
    alpha: a ? parseInt(a, 16) / 255 : 1
  };
}
var hex = {
  test: /* @__PURE__ */ isColorString("#"),
  parse: parseHex,
  transform: rgba.transform
};

// node_modules/framer-motion/dist/es/value/types/color/hsla.mjs
var hsla = {
  test: /* @__PURE__ */ isColorString("hsl", "hue"),
  parse: /* @__PURE__ */ splitColor("hue", "saturation", "lightness"),
  transform: ({ hue, saturation, lightness, alpha: alpha$1 = 1 }) => {
    return "hsla(" + Math.round(hue) + ", " + percent.transform(sanitize(saturation)) + ", " + percent.transform(sanitize(lightness)) + ", " + sanitize(alpha.transform(alpha$1)) + ")";
  }
};

// node_modules/framer-motion/dist/es/value/types/color/index.mjs
var color = {
  test: (v) => rgba.test(v) || hex.test(v) || hsla.test(v),
  parse: (v) => {
    if (rgba.test(v)) {
      return rgba.parse(v);
    } else if (hsla.test(v)) {
      return hsla.parse(v);
    } else {
      return hex.parse(v);
    }
  },
  transform: (v) => {
    return typeof v === "string" ? v : v.hasOwnProperty("red") ? rgba.transform(v) : hsla.transform(v);
  }
};

// node_modules/framer-motion/dist/es/value/types/utils/color-regex.mjs
var colorRegex = /(?:#[\da-f]{3,8}|(?:rgb|hsl)a?\((?:-?[\d.]+%?[,\s]+){2}-?[\d.]+%?\s*(?:[,/]\s*)?(?:\b\d+(?:\.\d+)?|\.\d+)?%?\))/giu;

// node_modules/framer-motion/dist/es/value/types/complex/index.mjs
function test(v) {
  var _a, _b;
  return isNaN(v) && typeof v === "string" && (((_a = v.match(floatRegex)) === null || _a === void 0 ? void 0 : _a.length) || 0) + (((_b = v.match(colorRegex)) === null || _b === void 0 ? void 0 : _b.length) || 0) > 0;
}
var NUMBER_TOKEN = "number";
var COLOR_TOKEN = "color";
var VAR_TOKEN = "var";
var VAR_FUNCTION_TOKEN = "var(";
var SPLIT_TOKEN = "${}";
var complexRegex = /var\s*\(\s*--(?:[\w-]+\s*|[\w-]+\s*,(?:\s*[^)(\s]|\s*\((?:[^)(]|\([^)(]*\))*\))+\s*)\)|#[\da-f]{3,8}|(?:rgb|hsl)a?\((?:-?[\d.]+%?[,\s]+){2}-?[\d.]+%?\s*(?:[,/]\s*)?(?:\b\d+(?:\.\d+)?|\.\d+)?%?\)|-?(?:\d+(?:\.\d+)?|\.\d+)/giu;
function analyseComplexValue(value) {
  const originalValue = value.toString();
  const values = [];
  const indexes = {
    color: [],
    number: [],
    var: []
  };
  const types = [];
  let i = 0;
  const tokenised = originalValue.replace(complexRegex, (parsedValue) => {
    if (color.test(parsedValue)) {
      indexes.color.push(i);
      types.push(COLOR_TOKEN);
      values.push(color.parse(parsedValue));
    } else if (parsedValue.startsWith(VAR_FUNCTION_TOKEN)) {
      indexes.var.push(i);
      types.push(VAR_TOKEN);
      values.push(parsedValue);
    } else {
      indexes.number.push(i);
      types.push(NUMBER_TOKEN);
      values.push(parseFloat(parsedValue));
    }
    ++i;
    return SPLIT_TOKEN;
  });
  const split = tokenised.split(SPLIT_TOKEN);
  return { values, split, indexes, types };
}
function parseComplexValue(v) {
  return analyseComplexValue(v).values;
}
function createTransformer(source) {
  const { split, types } = analyseComplexValue(source);
  const numSections = split.length;
  return (v) => {
    let output = "";
    for (let i = 0; i < numSections; i++) {
      output += split[i];
      if (v[i] !== void 0) {
        const type = types[i];
        if (type === NUMBER_TOKEN) {
          output += sanitize(v[i]);
        } else if (type === COLOR_TOKEN) {
          output += color.transform(v[i]);
        } else {
          output += v[i];
        }
      }
    }
    return output;
  };
}
var convertNumbersToZero = (v) => typeof v === "number" ? 0 : v;
function getAnimatableNone(v) {
  const parsed = parseComplexValue(v);
  const transformer = createTransformer(v);
  return transformer(parsed.map(convertNumbersToZero));
}
var complex = {
  test,
  parse: parseComplexValue,
  createTransformer,
  getAnimatableNone
};

// node_modules/framer-motion/dist/es/value/types/complex/filter.mjs
var maxDefaults = /* @__PURE__ */ new Set(["brightness", "contrast", "saturate", "opacity"]);
function applyDefaultFilter(v) {
  const [name, value] = v.slice(0, -1).split("(");
  if (name === "drop-shadow")
    return v;
  const [number2] = value.match(floatRegex) || [];
  if (!number2)
    return v;
  const unit = value.replace(number2, "");
  let defaultValue = maxDefaults.has(name) ? 1 : 0;
  if (number2 !== value)
    defaultValue *= 100;
  return name + "(" + defaultValue + unit + ")";
}
var functionRegex = /\b([a-z-]*)\(.*?\)/gu;
var filter = {
  ...complex,
  getAnimatableNone: (v) => {
    const functions = v.match(functionRegex);
    return functions ? functions.map(applyDefaultFilter).join(" ") : v;
  }
};

// node_modules/framer-motion/dist/es/render/dom/value-types/defaults.mjs
var defaultValueTypes = {
  ...numberValueTypes,
  // Color props
  color,
  backgroundColor: color,
  outlineColor: color,
  fill: color,
  stroke: color,
  // Border props
  borderColor: color,
  borderTopColor: color,
  borderRightColor: color,
  borderBottomColor: color,
  borderLeftColor: color,
  filter,
  WebkitFilter: filter
};
var getDefaultValueType = (key) => defaultValueTypes[key];

// node_modules/framer-motion/dist/es/render/dom/value-types/animatable-none.mjs
function getAnimatableNone2(key, value) {
  let defaultValueType = getDefaultValueType(key);
  if (defaultValueType !== filter)
    defaultValueType = complex;
  return defaultValueType.getAnimatableNone ? defaultValueType.getAnimatableNone(value) : void 0;
}

// node_modules/framer-motion/dist/es/render/html/utils/make-none-animatable.mjs
var invalidTemplates = /* @__PURE__ */ new Set(["auto", "none", "0"]);
function makeNoneKeyframesAnimatable(unresolvedKeyframes, noneKeyframeIndexes, name) {
  let i = 0;
  let animatableTemplate = void 0;
  while (i < unresolvedKeyframes.length && !animatableTemplate) {
    const keyframe = unresolvedKeyframes[i];
    if (typeof keyframe === "string" && !invalidTemplates.has(keyframe) && analyseComplexValue(keyframe).values.length) {
      animatableTemplate = unresolvedKeyframes[i];
    }
    i++;
  }
  if (animatableTemplate && name) {
    for (const noneIndex of noneKeyframeIndexes) {
      unresolvedKeyframes[noneIndex] = getAnimatableNone2(name, animatableTemplate);
    }
  }
}

// node_modules/framer-motion/dist/es/render/dom/utils/unit-conversion.mjs
var isNumOrPxType = (v) => v === number || v === px;
var getPosFromMatrix = (matrix, pos) => parseFloat(matrix.split(", ")[pos]);
var getTranslateFromMatrix = (pos2, pos3) => (_bbox, { transform: transform2 }) => {
  if (transform2 === "none" || !transform2)
    return 0;
  const matrix3d = transform2.match(/^matrix3d\((.+)\)$/u);
  if (matrix3d) {
    return getPosFromMatrix(matrix3d[1], pos3);
  } else {
    const matrix = transform2.match(/^matrix\((.+)\)$/u);
    if (matrix) {
      return getPosFromMatrix(matrix[1], pos2);
    } else {
      return 0;
    }
  }
};
var transformKeys = /* @__PURE__ */ new Set(["x", "y", "z"]);
var nonTranslationalTransformKeys = transformPropOrder.filter((key) => !transformKeys.has(key));
function removeNonTranslationalTransform(visualElement) {
  const removedTransforms = [];
  nonTranslationalTransformKeys.forEach((key) => {
    const value = visualElement.getValue(key);
    if (value !== void 0) {
      removedTransforms.push([key, value.get()]);
      value.set(key.startsWith("scale") ? 1 : 0);
    }
  });
  return removedTransforms;
}
var positionalValues = {
  // Dimensions
  width: ({ x }, { paddingLeft = "0", paddingRight = "0" }) => x.max - x.min - parseFloat(paddingLeft) - parseFloat(paddingRight),
  height: ({ y }, { paddingTop = "0", paddingBottom = "0" }) => y.max - y.min - parseFloat(paddingTop) - parseFloat(paddingBottom),
  top: (_bbox, { top }) => parseFloat(top),
  left: (_bbox, { left }) => parseFloat(left),
  bottom: ({ y }, { top }) => parseFloat(top) + (y.max - y.min),
  right: ({ x }, { left }) => parseFloat(left) + (x.max - x.min),
  // Transform
  x: getTranslateFromMatrix(4, 13),
  y: getTranslateFromMatrix(5, 14)
};
positionalValues.translateX = positionalValues.x;
positionalValues.translateY = positionalValues.y;

// node_modules/framer-motion/dist/es/render/utils/KeyframesResolver.mjs
var toResolve = /* @__PURE__ */ new Set();
var isScheduled = false;
var anyNeedsMeasurement = false;
function measureAllKeyframes() {
  if (anyNeedsMeasurement) {
    const resolversToMeasure = Array.from(toResolve).filter((resolver) => resolver.needsMeasurement);
    const elementsToMeasure = new Set(resolversToMeasure.map((resolver) => resolver.element));
    const transformsToRestore = /* @__PURE__ */ new Map();
    elementsToMeasure.forEach((element) => {
      const removedTransforms = removeNonTranslationalTransform(element);
      if (!removedTransforms.length)
        return;
      transformsToRestore.set(element, removedTransforms);
      element.render();
    });
    resolversToMeasure.forEach((resolver) => resolver.measureInitialState());
    elementsToMeasure.forEach((element) => {
      element.render();
      const restore = transformsToRestore.get(element);
      if (restore) {
        restore.forEach(([key, value]) => {
          var _a;
          (_a = element.getValue(key)) === null || _a === void 0 ? void 0 : _a.set(value);
        });
      }
    });
    resolversToMeasure.forEach((resolver) => resolver.measureEndState());
    resolversToMeasure.forEach((resolver) => {
      if (resolver.suspendedScrollY !== void 0) {
        window.scrollTo(0, resolver.suspendedScrollY);
      }
    });
  }
  anyNeedsMeasurement = false;
  isScheduled = false;
  toResolve.forEach((resolver) => resolver.complete());
  toResolve.clear();
}
function readAllKeyframes() {
  toResolve.forEach((resolver) => {
    resolver.readKeyframes();
    if (resolver.needsMeasurement) {
      anyNeedsMeasurement = true;
    }
  });
}
function flushKeyframeResolvers() {
  readAllKeyframes();
  measureAllKeyframes();
}
var KeyframeResolver = class {
  constructor(unresolvedKeyframes, onComplete, name, motionValue2, element, isAsync = false) {
    this.isComplete = false;
    this.isAsync = false;
    this.needsMeasurement = false;
    this.isScheduled = false;
    this.unresolvedKeyframes = [...unresolvedKeyframes];
    this.onComplete = onComplete;
    this.name = name;
    this.motionValue = motionValue2;
    this.element = element;
    this.isAsync = isAsync;
  }
  scheduleResolve() {
    this.isScheduled = true;
    if (this.isAsync) {
      toResolve.add(this);
      if (!isScheduled) {
        isScheduled = true;
        frame.read(readAllKeyframes);
        frame.resolveKeyframes(measureAllKeyframes);
      }
    } else {
      this.readKeyframes();
      this.complete();
    }
  }
  readKeyframes() {
    const { unresolvedKeyframes, name, element, motionValue: motionValue2 } = this;
    for (let i = 0; i < unresolvedKeyframes.length; i++) {
      if (unresolvedKeyframes[i] === null) {
        if (i === 0) {
          const currentValue = motionValue2 === null || motionValue2 === void 0 ? void 0 : motionValue2.get();
          const finalKeyframe = unresolvedKeyframes[unresolvedKeyframes.length - 1];
          if (currentValue !== void 0) {
            unresolvedKeyframes[0] = currentValue;
          } else if (element && name) {
            const valueAsRead = element.readValue(name, finalKeyframe);
            if (valueAsRead !== void 0 && valueAsRead !== null) {
              unresolvedKeyframes[0] = valueAsRead;
            }
          }
          if (unresolvedKeyframes[0] === void 0) {
            unresolvedKeyframes[0] = finalKeyframe;
          }
          if (motionValue2 && currentValue === void 0) {
            motionValue2.set(unresolvedKeyframes[0]);
          }
        } else {
          unresolvedKeyframes[i] = unresolvedKeyframes[i - 1];
        }
      }
    }
  }
  setFinalKeyframe() {
  }
  measureInitialState() {
  }
  renderEndStyles() {
  }
  measureEndState() {
  }
  complete() {
    this.isComplete = true;
    this.onComplete(this.unresolvedKeyframes, this.finalKeyframe);
    toResolve.delete(this);
  }
  cancel() {
    if (!this.isComplete) {
      this.isScheduled = false;
      toResolve.delete(this);
    }
  }
  resume() {
    if (!this.isComplete)
      this.scheduleResolve();
  }
};

// node_modules/framer-motion/dist/es/utils/is-numerical-string.mjs
var isNumericalString = (v) => /^-?(?:\d+(?:\.\d+)?|\.\d+)$/u.test(v);

// node_modules/framer-motion/dist/es/render/dom/utils/css-variables-conversion.mjs
var splitCSSVariableRegex = (
  // eslint-disable-next-line redos-detector/no-unsafe-regex -- false positive, as it can match a lot of words
  /^var\(--(?:([\w-]+)|([\w-]+), ?([a-zA-Z\d ()%#.,-]+))\)/u
);
function parseCSSVariable(current) {
  const match = splitCSSVariableRegex.exec(current);
  if (!match)
    return [,];
  const [, token1, token2, fallback] = match;
  return [`--${token1 !== null && token1 !== void 0 ? token1 : token2}`, fallback];
}
var maxDepth = 4;
function getVariableValue(current, element, depth = 1) {
  invariant(depth <= maxDepth, `Max CSS variable fallback depth detected in property "${current}". This may indicate a circular fallback dependency.`);
  const [token, fallback] = parseCSSVariable(current);
  if (!token)
    return;
  const resolved = window.getComputedStyle(element).getPropertyValue(token);
  if (resolved) {
    const trimmed = resolved.trim();
    return isNumericalString(trimmed) ? parseFloat(trimmed) : trimmed;
  }
  return isCSSVariableToken(fallback) ? getVariableValue(fallback, element, depth + 1) : fallback;
}

// node_modules/framer-motion/dist/es/render/dom/value-types/test.mjs
var testValueType = (v) => (type) => type.test(v);

// node_modules/framer-motion/dist/es/render/dom/value-types/type-auto.mjs
var auto = {
  test: (v) => v === "auto",
  parse: (v) => v
};

// node_modules/framer-motion/dist/es/render/dom/value-types/dimensions.mjs
var dimensionValueTypes = [number, px, percent, degrees, vw, vh, auto];
var findDimensionValueType = (v) => dimensionValueTypes.find(testValueType(v));

// node_modules/framer-motion/dist/es/render/dom/DOMKeyframesResolver.mjs
var DOMKeyframesResolver = class extends KeyframeResolver {
  constructor(unresolvedKeyframes, onComplete, name, motionValue2, element) {
    super(unresolvedKeyframes, onComplete, name, motionValue2, element, true);
  }
  readKeyframes() {
    const { unresolvedKeyframes, element, name } = this;
    if (!element || !element.current)
      return;
    super.readKeyframes();
    for (let i = 0; i < unresolvedKeyframes.length; i++) {
      let keyframe = unresolvedKeyframes[i];
      if (typeof keyframe === "string") {
        keyframe = keyframe.trim();
        if (isCSSVariableToken(keyframe)) {
          const resolved = getVariableValue(keyframe, element.current);
          if (resolved !== void 0) {
            unresolvedKeyframes[i] = resolved;
          }
          if (i === unresolvedKeyframes.length - 1) {
            this.finalKeyframe = keyframe;
          }
        }
      }
    }
    this.resolveNoneKeyframes();
    if (!positionalKeys.has(name) || unresolvedKeyframes.length !== 2) {
      return;
    }
    const [origin, target] = unresolvedKeyframes;
    const originType = findDimensionValueType(origin);
    const targetType = findDimensionValueType(target);
    if (originType === targetType)
      return;
    if (isNumOrPxType(originType) && isNumOrPxType(targetType)) {
      for (let i = 0; i < unresolvedKeyframes.length; i++) {
        const value = unresolvedKeyframes[i];
        if (typeof value === "string") {
          unresolvedKeyframes[i] = parseFloat(value);
        }
      }
    } else {
      this.needsMeasurement = true;
    }
  }
  resolveNoneKeyframes() {
    const { unresolvedKeyframes, name } = this;
    const noneKeyframeIndexes = [];
    for (let i = 0; i < unresolvedKeyframes.length; i++) {
      if (isNone(unresolvedKeyframes[i])) {
        noneKeyframeIndexes.push(i);
      }
    }
    if (noneKeyframeIndexes.length) {
      makeNoneKeyframesAnimatable(unresolvedKeyframes, noneKeyframeIndexes, name);
    }
  }
  measureInitialState() {
    const { element, unresolvedKeyframes, name } = this;
    if (!element || !element.current)
      return;
    if (name === "height") {
      this.suspendedScrollY = window.pageYOffset;
    }
    this.measuredOrigin = positionalValues[name](element.measureViewportBox(), window.getComputedStyle(element.current));
    unresolvedKeyframes[0] = this.measuredOrigin;
    const measureKeyframe = unresolvedKeyframes[unresolvedKeyframes.length - 1];
    if (measureKeyframe !== void 0) {
      element.getValue(name, measureKeyframe).jump(measureKeyframe, false);
    }
  }
  measureEndState() {
    var _a;
    const { element, name, unresolvedKeyframes } = this;
    if (!element || !element.current)
      return;
    const value = element.getValue(name);
    value && value.jump(this.measuredOrigin, false);
    const finalKeyframeIndex = unresolvedKeyframes.length - 1;
    const finalKeyframe = unresolvedKeyframes[finalKeyframeIndex];
    unresolvedKeyframes[finalKeyframeIndex] = positionalValues[name](element.measureViewportBox(), window.getComputedStyle(element.current));
    if (finalKeyframe !== null && this.finalKeyframe === void 0) {
      this.finalKeyframe = finalKeyframe;
    }
    if ((_a = this.removedTransforms) === null || _a === void 0 ? void 0 : _a.length) {
      this.removedTransforms.forEach(([unsetTransformName, unsetTransformValue]) => {
        element.getValue(unsetTransformName).set(unsetTransformValue);
      });
    }
    this.resolveNoneKeyframes();
  }
};

// node_modules/framer-motion/dist/es/animation/utils/is-animatable.mjs
var isAnimatable = (value, name) => {
  if (name === "zIndex")
    return false;
  if (typeof value === "number" || Array.isArray(value))
    return true;
  if (typeof value === "string" && // It's animatable if we have a string
  (complex.test(value) || value === "0") && // And it contains numbers and/or colors
  !value.startsWith("url(")) {
    return true;
  }
  return false;
};

// node_modules/framer-motion/dist/es/animation/animators/utils/can-animate.mjs
function hasKeyframesChanged(keyframes2) {
  const current = keyframes2[0];
  if (keyframes2.length === 1)
    return true;
  for (let i = 0; i < keyframes2.length; i++) {
    if (keyframes2[i] !== current)
      return true;
  }
}
function canAnimate(keyframes2, name, type, velocity) {
  const originKeyframe = keyframes2[0];
  if (originKeyframe === null)
    return false;
  if (name === "display" || name === "visibility")
    return true;
  const targetKeyframe = keyframes2[keyframes2.length - 1];
  const isOriginAnimatable = isAnimatable(originKeyframe, name);
  const isTargetAnimatable = isAnimatable(targetKeyframe, name);
  warning(isOriginAnimatable === isTargetAnimatable, `You are trying to animate ${name} from "${originKeyframe}" to "${targetKeyframe}". ${originKeyframe} is not an animatable value - to enable this animation set ${originKeyframe} to a value animatable to ${targetKeyframe} via the \`style\` property.`);
  if (!isOriginAnimatable || !isTargetAnimatable) {
    return false;
  }
  return hasKeyframesChanged(keyframes2) || (type === "spring" || isGenerator(type)) && velocity;
}

// node_modules/framer-motion/dist/es/animation/animators/waapi/utils/get-final-keyframe.mjs
var isNotNull = (value) => value !== null;
function getFinalKeyframe(keyframes2, { repeat, repeatType = "loop" }, finalKeyframe) {
  const resolvedKeyframes = keyframes2.filter(isNotNull);
  const index = repeat && repeatType !== "loop" && repeat % 2 === 1 ? 0 : resolvedKeyframes.length - 1;
  return !index || finalKeyframe === void 0 ? resolvedKeyframes[index] : finalKeyframe;
}

// node_modules/framer-motion/dist/es/animation/animators/BaseAnimation.mjs
var MAX_RESOLVE_DELAY = 40;
var BaseAnimation = class {
  constructor({ autoplay = true, delay: delay2 = 0, type = "keyframes", repeat = 0, repeatDelay = 0, repeatType = "loop", ...options }) {
    this.isStopped = false;
    this.hasAttemptedResolve = false;
    this.createdAt = time.now();
    this.options = {
      autoplay,
      delay: delay2,
      type,
      repeat,
      repeatDelay,
      repeatType,
      ...options
    };
    this.updateFinishedPromise();
  }
  /**
   * This method uses the createdAt and resolvedAt to calculate the
   * animation startTime. *Ideally*, we would use the createdAt time as t=0
   * as the following frame would then be the first frame of the animation in
   * progress, which would feel snappier.
   *
   * However, if there's a delay (main thread work) between the creation of
   * the animation and the first commited frame, we prefer to use resolvedAt
   * to avoid a sudden jump into the animation.
   */
  calcStartTime() {
    if (!this.resolvedAt)
      return this.createdAt;
    return this.resolvedAt - this.createdAt > MAX_RESOLVE_DELAY ? this.resolvedAt : this.createdAt;
  }
  /**
   * A getter for resolved data. If keyframes are not yet resolved, accessing
   * this.resolved will synchronously flush all pending keyframe resolvers.
   * This is a deoptimisation, but at its worst still batches read/writes.
   */
  get resolved() {
    if (!this._resolved && !this.hasAttemptedResolve) {
      flushKeyframeResolvers();
    }
    return this._resolved;
  }
  /**
   * A method to be called when the keyframes resolver completes. This method
   * will check if its possible to run the animation and, if not, skip it.
   * Otherwise, it will call initPlayback on the implementing class.
   */
  onKeyframesResolved(keyframes2, finalKeyframe) {
    this.resolvedAt = time.now();
    this.hasAttemptedResolve = true;
    const { name, type, velocity, delay: delay2, onComplete, onUpdate, isGenerator: isGenerator2 } = this.options;
    if (!isGenerator2 && !canAnimate(keyframes2, name, type, velocity)) {
      if (instantAnimationState.current || !delay2) {
        onUpdate && onUpdate(getFinalKeyframe(keyframes2, this.options, finalKeyframe));
        onComplete && onComplete();
        this.resolveFinishedPromise();
        return;
      } else {
        this.options.duration = 0;
      }
    }
    const resolvedAnimation = this.initPlayback(keyframes2, finalKeyframe);
    if (resolvedAnimation === false)
      return;
    this._resolved = {
      keyframes: keyframes2,
      finalKeyframe,
      ...resolvedAnimation
    };
    this.onPostResolved();
  }
  onPostResolved() {
  }
  /**
   * Allows the returned animation to be awaited or promise-chained. Currently
   * resolves when the animation finishes at all but in a future update could/should
   * reject if its cancels.
   */
  then(resolve, reject) {
    return this.currentFinishedPromise.then(resolve, reject);
  }
  flatten() {
    this.options.type = "keyframes";
    this.options.ease = "linear";
  }
  updateFinishedPromise() {
    this.currentFinishedPromise = new Promise((resolve) => {
      this.resolveFinishedPromise = resolve;
    });
  }
};

// node_modules/framer-motion/dist/es/utils/mix/number.mjs
var mixNumber = (from, to, progress2) => {
  return from + (to - from) * progress2;
};

// node_modules/framer-motion/dist/es/utils/hsla-to-rgba.mjs
function hueToRgb(p, q, t) {
  if (t < 0)
    t += 1;
  if (t > 1)
    t -= 1;
  if (t < 1 / 6)
    return p + (q - p) * 6 * t;
  if (t < 1 / 2)
    return q;
  if (t < 2 / 3)
    return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}
function hslaToRgba({ hue, saturation, lightness, alpha: alpha2 }) {
  hue /= 360;
  saturation /= 100;
  lightness /= 100;
  let red = 0;
  let green = 0;
  let blue = 0;
  if (!saturation) {
    red = green = blue = lightness;
  } else {
    const q = lightness < 0.5 ? lightness * (1 + saturation) : lightness + saturation - lightness * saturation;
    const p = 2 * lightness - q;
    red = hueToRgb(p, q, hue + 1 / 3);
    green = hueToRgb(p, q, hue);
    blue = hueToRgb(p, q, hue - 1 / 3);
  }
  return {
    red: Math.round(red * 255),
    green: Math.round(green * 255),
    blue: Math.round(blue * 255),
    alpha: alpha2
  };
}

// node_modules/framer-motion/dist/es/utils/mix/immediate.mjs
function mixImmediate(a, b) {
  return (p) => p > 0 ? b : a;
}

// node_modules/framer-motion/dist/es/utils/mix/color.mjs
var mixLinearColor = (from, to, v) => {
  const fromExpo = from * from;
  const expo = v * (to * to - fromExpo) + fromExpo;
  return expo < 0 ? 0 : Math.sqrt(expo);
};
var colorTypes = [hex, rgba, hsla];
var getColorType = (v) => colorTypes.find((type) => type.test(v));
function asRGBA(color2) {
  const type = getColorType(color2);
  warning(Boolean(type), `'${color2}' is not an animatable color. Use the equivalent color code instead.`);
  if (!Boolean(type))
    return false;
  let model = type.parse(color2);
  if (type === hsla) {
    model = hslaToRgba(model);
  }
  return model;
}
var mixColor = (from, to) => {
  const fromRGBA = asRGBA(from);
  const toRGBA = asRGBA(to);
  if (!fromRGBA || !toRGBA) {
    return mixImmediate(from, to);
  }
  const blended = { ...fromRGBA };
  return (v) => {
    blended.red = mixLinearColor(fromRGBA.red, toRGBA.red, v);
    blended.green = mixLinearColor(fromRGBA.green, toRGBA.green, v);
    blended.blue = mixLinearColor(fromRGBA.blue, toRGBA.blue, v);
    blended.alpha = mixNumber(fromRGBA.alpha, toRGBA.alpha, v);
    return rgba.transform(blended);
  };
};

// node_modules/framer-motion/dist/es/utils/pipe.mjs
var combineFunctions = (a, b) => (v) => b(a(v));
var pipe = (...transformers) => transformers.reduce(combineFunctions);

// node_modules/framer-motion/dist/es/utils/mix/visibility.mjs
var invisibleValues = /* @__PURE__ */ new Set(["none", "hidden"]);
function mixVisibility(origin, target) {
  if (invisibleValues.has(origin)) {
    return (p) => p <= 0 ? origin : target;
  } else {
    return (p) => p >= 1 ? target : origin;
  }
}

// node_modules/framer-motion/dist/es/utils/mix/complex.mjs
function mixNumber2(a, b) {
  return (p) => mixNumber(a, b, p);
}
function getMixer(a) {
  if (typeof a === "number") {
    return mixNumber2;
  } else if (typeof a === "string") {
    return isCSSVariableToken(a) ? mixImmediate : color.test(a) ? mixColor : mixComplex;
  } else if (Array.isArray(a)) {
    return mixArray;
  } else if (typeof a === "object") {
    return color.test(a) ? mixColor : mixObject;
  }
  return mixImmediate;
}
function mixArray(a, b) {
  const output = [...a];
  const numValues = output.length;
  const blendValue = a.map((v, i) => getMixer(v)(v, b[i]));
  return (p) => {
    for (let i = 0; i < numValues; i++) {
      output[i] = blendValue[i](p);
    }
    return output;
  };
}
function mixObject(a, b) {
  const output = { ...a, ...b };
  const blendValue = {};
  for (const key in output) {
    if (a[key] !== void 0 && b[key] !== void 0) {
      blendValue[key] = getMixer(a[key])(a[key], b[key]);
    }
  }
  return (v) => {
    for (const key in blendValue) {
      output[key] = blendValue[key](v);
    }
    return output;
  };
}
function matchOrder(origin, target) {
  var _a;
  const orderedOrigin = [];
  const pointers = { color: 0, var: 0, number: 0 };
  for (let i = 0; i < target.values.length; i++) {
    const type = target.types[i];
    const originIndex = origin.indexes[type][pointers[type]];
    const originValue = (_a = origin.values[originIndex]) !== null && _a !== void 0 ? _a : 0;
    orderedOrigin[i] = originValue;
    pointers[type]++;
  }
  return orderedOrigin;
}
var mixComplex = (origin, target) => {
  const template = complex.createTransformer(target);
  const originStats = analyseComplexValue(origin);
  const targetStats = analyseComplexValue(target);
  const canInterpolate = originStats.indexes.var.length === targetStats.indexes.var.length && originStats.indexes.color.length === targetStats.indexes.color.length && originStats.indexes.number.length >= targetStats.indexes.number.length;
  if (canInterpolate) {
    if (invisibleValues.has(origin) && !targetStats.values.length || invisibleValues.has(target) && !originStats.values.length) {
      return mixVisibility(origin, target);
    }
    return pipe(mixArray(matchOrder(originStats, targetStats), targetStats.values), template);
  } else {
    warning(true, `Complex values '${origin}' and '${target}' too different to mix. Ensure all colors are of the same type, and that each contains the same quantity of number and color values. Falling back to instant transition.`);
    return mixImmediate(origin, target);
  }
};

// node_modules/framer-motion/dist/es/utils/mix/index.mjs
function mix(from, to, p) {
  if (typeof from === "number" && typeof to === "number" && typeof p === "number") {
    return mixNumber(from, to, p);
  }
  const mixer = getMixer(from);
  return mixer(from, to);
}

// node_modules/framer-motion/dist/es/animation/generators/utils/velocity.mjs
var velocitySampleDuration = 5;
function calcGeneratorVelocity(resolveValue, t, current) {
  const prevT = Math.max(t - velocitySampleDuration, 0);
  return velocityPerSecond(current - resolveValue(prevT), t - prevT);
}

// node_modules/framer-motion/dist/es/animation/generators/spring/defaults.mjs
var springDefaults = {
  // Default spring physics
  stiffness: 100,
  damping: 10,
  mass: 1,
  velocity: 0,
  // Default duration/bounce-based options
  duration: 800,
  // in ms
  bounce: 0.3,
  visualDuration: 0.3,
  // in seconds
  // Rest thresholds
  restSpeed: {
    granular: 0.01,
    default: 2
  },
  restDelta: {
    granular: 5e-3,
    default: 0.5
  },
  // Limits
  minDuration: 0.01,
  // in seconds
  maxDuration: 10,
  // in seconds
  minDamping: 0.05,
  maxDamping: 1
};

// node_modules/framer-motion/dist/es/animation/generators/spring/find.mjs
var safeMin = 1e-3;
function findSpring({ duration = springDefaults.duration, bounce = springDefaults.bounce, velocity = springDefaults.velocity, mass = springDefaults.mass }) {
  let envelope;
  let derivative;
  warning(duration <= secondsToMilliseconds(springDefaults.maxDuration), "Spring duration must be 10 seconds or less");
  let dampingRatio = 1 - bounce;
  dampingRatio = clamp(springDefaults.minDamping, springDefaults.maxDamping, dampingRatio);
  duration = clamp(springDefaults.minDuration, springDefaults.maxDuration, millisecondsToSeconds(duration));
  if (dampingRatio < 1) {
    envelope = (undampedFreq2) => {
      const exponentialDecay = undampedFreq2 * dampingRatio;
      const delta = exponentialDecay * duration;
      const a = exponentialDecay - velocity;
      const b = calcAngularFreq(undampedFreq2, dampingRatio);
      const c = Math.exp(-delta);
      return safeMin - a / b * c;
    };
    derivative = (undampedFreq2) => {
      const exponentialDecay = undampedFreq2 * dampingRatio;
      const delta = exponentialDecay * duration;
      const d = delta * velocity + velocity;
      const e = Math.pow(dampingRatio, 2) * Math.pow(undampedFreq2, 2) * duration;
      const f = Math.exp(-delta);
      const g = calcAngularFreq(Math.pow(undampedFreq2, 2), dampingRatio);
      const factor = -envelope(undampedFreq2) + safeMin > 0 ? -1 : 1;
      return factor * ((d - e) * f) / g;
    };
  } else {
    envelope = (undampedFreq2) => {
      const a = Math.exp(-undampedFreq2 * duration);
      const b = (undampedFreq2 - velocity) * duration + 1;
      return -safeMin + a * b;
    };
    derivative = (undampedFreq2) => {
      const a = Math.exp(-undampedFreq2 * duration);
      const b = (velocity - undampedFreq2) * (duration * duration);
      return a * b;
    };
  }
  const initialGuess = 5 / duration;
  const undampedFreq = approximateRoot(envelope, derivative, initialGuess);
  duration = secondsToMilliseconds(duration);
  if (isNaN(undampedFreq)) {
    return {
      stiffness: springDefaults.stiffness,
      damping: springDefaults.damping,
      duration
    };
  } else {
    const stiffness = Math.pow(undampedFreq, 2) * mass;
    return {
      stiffness,
      damping: dampingRatio * 2 * Math.sqrt(mass * stiffness),
      duration
    };
  }
}
var rootIterations = 12;
function approximateRoot(envelope, derivative, initialGuess) {
  let result = initialGuess;
  for (let i = 1; i < rootIterations; i++) {
    result = result - envelope(result) / derivative(result);
  }
  return result;
}
function calcAngularFreq(undampedFreq, dampingRatio) {
  return undampedFreq * Math.sqrt(1 - dampingRatio * dampingRatio);
}

// node_modules/framer-motion/dist/es/animation/generators/spring/index.mjs
var durationKeys = ["duration", "bounce"];
var physicsKeys = ["stiffness", "damping", "mass"];
function isSpringType(options, keys2) {
  return keys2.some((key) => options[key] !== void 0);
}
function getSpringOptions(options) {
  let springOptions = {
    velocity: springDefaults.velocity,
    stiffness: springDefaults.stiffness,
    damping: springDefaults.damping,
    mass: springDefaults.mass,
    isResolvedFromDuration: false,
    ...options
  };
  if (!isSpringType(options, physicsKeys) && isSpringType(options, durationKeys)) {
    if (options.visualDuration) {
      const visualDuration = options.visualDuration;
      const root = 2 * Math.PI / (visualDuration * 1.2);
      const stiffness = root * root;
      const damping = 2 * clamp(0.05, 1, 1 - (options.bounce || 0)) * Math.sqrt(stiffness);
      springOptions = {
        ...springOptions,
        mass: springDefaults.mass,
        stiffness,
        damping
      };
    } else {
      const derived = findSpring(options);
      springOptions = {
        ...springOptions,
        ...derived,
        mass: springDefaults.mass
      };
      springOptions.isResolvedFromDuration = true;
    }
  }
  return springOptions;
}
function spring(optionsOrVisualDuration = springDefaults.visualDuration, bounce = springDefaults.bounce) {
  const options = typeof optionsOrVisualDuration !== "object" ? {
    visualDuration: optionsOrVisualDuration,
    keyframes: [0, 1],
    bounce
  } : optionsOrVisualDuration;
  let { restSpeed, restDelta } = options;
  const origin = options.keyframes[0];
  const target = options.keyframes[options.keyframes.length - 1];
  const state2 = { done: false, value: origin };
  const { stiffness, damping, mass, duration, velocity, isResolvedFromDuration } = getSpringOptions({
    ...options,
    velocity: -millisecondsToSeconds(options.velocity || 0)
  });
  const initialVelocity = velocity || 0;
  const dampingRatio = damping / (2 * Math.sqrt(stiffness * mass));
  const initialDelta = target - origin;
  const undampedAngularFreq = millisecondsToSeconds(Math.sqrt(stiffness / mass));
  const isGranularScale = Math.abs(initialDelta) < 5;
  restSpeed || (restSpeed = isGranularScale ? springDefaults.restSpeed.granular : springDefaults.restSpeed.default);
  restDelta || (restDelta = isGranularScale ? springDefaults.restDelta.granular : springDefaults.restDelta.default);
  let resolveSpring;
  if (dampingRatio < 1) {
    const angularFreq = calcAngularFreq(undampedAngularFreq, dampingRatio);
    resolveSpring = (t) => {
      const envelope = Math.exp(-dampingRatio * undampedAngularFreq * t);
      return target - envelope * ((initialVelocity + dampingRatio * undampedAngularFreq * initialDelta) / angularFreq * Math.sin(angularFreq * t) + initialDelta * Math.cos(angularFreq * t));
    };
  } else if (dampingRatio === 1) {
    resolveSpring = (t) => target - Math.exp(-undampedAngularFreq * t) * (initialDelta + (initialVelocity + undampedAngularFreq * initialDelta) * t);
  } else {
    const dampedAngularFreq = undampedAngularFreq * Math.sqrt(dampingRatio * dampingRatio - 1);
    resolveSpring = (t) => {
      const envelope = Math.exp(-dampingRatio * undampedAngularFreq * t);
      const freqForT = Math.min(dampedAngularFreq * t, 300);
      return target - envelope * ((initialVelocity + dampingRatio * undampedAngularFreq * initialDelta) * Math.sinh(freqForT) + dampedAngularFreq * initialDelta * Math.cosh(freqForT)) / dampedAngularFreq;
    };
  }
  const generator = {
    calculatedDuration: isResolvedFromDuration ? duration || null : null,
    next: (t) => {
      const current = resolveSpring(t);
      if (!isResolvedFromDuration) {
        let currentVelocity = 0;
        if (dampingRatio < 1) {
          currentVelocity = t === 0 ? secondsToMilliseconds(initialVelocity) : calcGeneratorVelocity(resolveSpring, t, current);
        }
        const isBelowVelocityThreshold = Math.abs(currentVelocity) <= restSpeed;
        const isBelowDisplacementThreshold = Math.abs(target - current) <= restDelta;
        state2.done = isBelowVelocityThreshold && isBelowDisplacementThreshold;
      } else {
        state2.done = t >= duration;
      }
      state2.value = state2.done ? target : current;
      return state2;
    },
    toString: () => {
      const calculatedDuration = Math.min(calcGeneratorDuration(generator), maxGeneratorDuration);
      const easing = generateLinearEasing((progress2) => generator.next(calculatedDuration * progress2).value, calculatedDuration, 30);
      return calculatedDuration + "ms " + easing;
    }
  };
  return generator;
}

// node_modules/framer-motion/dist/es/animation/generators/inertia.mjs
function inertia({ keyframes: keyframes2, velocity = 0, power = 0.8, timeConstant = 325, bounceDamping = 10, bounceStiffness = 500, modifyTarget, min, max, restDelta = 0.5, restSpeed }) {
  const origin = keyframes2[0];
  const state2 = {
    done: false,
    value: origin
  };
  const isOutOfBounds = (v) => min !== void 0 && v < min || max !== void 0 && v > max;
  const nearestBoundary = (v) => {
    if (min === void 0)
      return max;
    if (max === void 0)
      return min;
    return Math.abs(min - v) < Math.abs(max - v) ? min : max;
  };
  let amplitude = power * velocity;
  const ideal = origin + amplitude;
  const target = modifyTarget === void 0 ? ideal : modifyTarget(ideal);
  if (target !== ideal)
    amplitude = target - origin;
  const calcDelta = (t) => -amplitude * Math.exp(-t / timeConstant);
  const calcLatest = (t) => target + calcDelta(t);
  const applyFriction = (t) => {
    const delta = calcDelta(t);
    const latest = calcLatest(t);
    state2.done = Math.abs(delta) <= restDelta;
    state2.value = state2.done ? target : latest;
  };
  let timeReachedBoundary;
  let spring$1;
  const checkCatchBoundary = (t) => {
    if (!isOutOfBounds(state2.value))
      return;
    timeReachedBoundary = t;
    spring$1 = spring({
      keyframes: [state2.value, nearestBoundary(state2.value)],
      velocity: calcGeneratorVelocity(calcLatest, t, state2.value),
      // TODO: This should be passing * 1000
      damping: bounceDamping,
      stiffness: bounceStiffness,
      restDelta,
      restSpeed
    });
  };
  checkCatchBoundary(0);
  return {
    calculatedDuration: null,
    next: (t) => {
      let hasUpdatedFrame = false;
      if (!spring$1 && timeReachedBoundary === void 0) {
        hasUpdatedFrame = true;
        applyFriction(t);
        checkCatchBoundary(t);
      }
      if (timeReachedBoundary !== void 0 && t >= timeReachedBoundary) {
        return spring$1.next(t - timeReachedBoundary);
      } else {
        !hasUpdatedFrame && applyFriction(t);
        return state2;
      }
    }
  };
}

// node_modules/framer-motion/dist/es/easing/ease.mjs
var easeIn = /* @__PURE__ */ cubicBezier(0.42, 0, 1, 1);
var easeOut = /* @__PURE__ */ cubicBezier(0, 0, 0.58, 1);
var easeInOut = /* @__PURE__ */ cubicBezier(0.42, 0, 0.58, 1);

// node_modules/framer-motion/dist/es/easing/utils/is-easing-array.mjs
var isEasingArray = (ease2) => {
  return Array.isArray(ease2) && typeof ease2[0] !== "number";
};

// node_modules/framer-motion/dist/es/easing/utils/map.mjs
var easingLookup = {
  linear: noop,
  easeIn,
  easeInOut,
  easeOut,
  circIn,
  circInOut,
  circOut,
  backIn,
  backInOut,
  backOut,
  anticipate
};
var easingDefinitionToFunction = (definition) => {
  if (isBezierDefinition(definition)) {
    invariant(definition.length === 4, `Cubic bezier arrays must contain four numerical values.`);
    const [x1, y1, x2, y2] = definition;
    return cubicBezier(x1, y1, x2, y2);
  } else if (typeof definition === "string") {
    invariant(easingLookup[definition] !== void 0, `Invalid easing type '${definition}'`);
    return easingLookup[definition];
  }
  return definition;
};

// node_modules/framer-motion/dist/es/utils/interpolate.mjs
function createMixers(output, ease2, customMixer) {
  const mixers = [];
  const mixerFactory = customMixer || mix;
  const numMixers = output.length - 1;
  for (let i = 0; i < numMixers; i++) {
    let mixer = mixerFactory(output[i], output[i + 1]);
    if (ease2) {
      const easingFunction = Array.isArray(ease2) ? ease2[i] || noop : ease2;
      mixer = pipe(easingFunction, mixer);
    }
    mixers.push(mixer);
  }
  return mixers;
}
function interpolate(input, output, { clamp: isClamp = true, ease: ease2, mixer } = {}) {
  const inputLength = input.length;
  invariant(inputLength === output.length, "Both input and output ranges must be the same length");
  if (inputLength === 1)
    return () => output[0];
  if (inputLength === 2 && output[0] === output[1])
    return () => output[1];
  const isZeroDeltaRange = input[0] === input[1];
  if (input[0] > input[inputLength - 1]) {
    input = [...input].reverse();
    output = [...output].reverse();
  }
  const mixers = createMixers(output, ease2, mixer);
  const numMixers = mixers.length;
  const interpolator = (v) => {
    if (isZeroDeltaRange && v < input[0])
      return output[0];
    let i = 0;
    if (numMixers > 1) {
      for (; i < input.length - 2; i++) {
        if (v < input[i + 1])
          break;
      }
    }
    const progressInRange = progress(input[i], input[i + 1], v);
    return mixers[i](progressInRange);
  };
  return isClamp ? (v) => interpolator(clamp(input[0], input[inputLength - 1], v)) : interpolator;
}

// node_modules/framer-motion/dist/es/utils/offsets/fill.mjs
function fillOffset(offset, remaining) {
  const min = offset[offset.length - 1];
  for (let i = 1; i <= remaining; i++) {
    const offsetProgress = progress(0, remaining, i);
    offset.push(mixNumber(min, 1, offsetProgress));
  }
}

// node_modules/framer-motion/dist/es/utils/offsets/default.mjs
function defaultOffset(arr) {
  const offset = [0];
  fillOffset(offset, arr.length - 1);
  return offset;
}

// node_modules/framer-motion/dist/es/utils/offsets/time.mjs
function convertOffsetToTimes(offset, duration) {
  return offset.map((o) => o * duration);
}

// node_modules/framer-motion/dist/es/animation/generators/keyframes.mjs
function defaultEasing(values, easing) {
  return values.map(() => easing || easeInOut).splice(0, values.length - 1);
}
function keyframes({ duration = 300, keyframes: keyframeValues, times, ease: ease2 = "easeInOut" }) {
  const easingFunctions = isEasingArray(ease2) ? ease2.map(easingDefinitionToFunction) : easingDefinitionToFunction(ease2);
  const state2 = {
    done: false,
    value: keyframeValues[0]
  };
  const absoluteTimes = convertOffsetToTimes(
    // Only use the provided offsets if they're the correct length
    // TODO Maybe we should warn here if there's a length mismatch
    times && times.length === keyframeValues.length ? times : defaultOffset(keyframeValues),
    duration
  );
  const mapTimeToKeyframe = interpolate(absoluteTimes, keyframeValues, {
    ease: Array.isArray(easingFunctions) ? easingFunctions : defaultEasing(keyframeValues, easingFunctions)
  });
  return {
    calculatedDuration: duration,
    next: (t) => {
      state2.value = mapTimeToKeyframe(t);
      state2.done = t >= duration;
      return state2;
    }
  };
}

// node_modules/framer-motion/dist/es/animation/animators/drivers/driver-frameloop.mjs
var frameloopDriver = (update) => {
  const passTimestamp = ({ timestamp }) => update(timestamp);
  return {
    start: () => frame.update(passTimestamp, true),
    stop: () => cancelFrame(passTimestamp),
    /**
     * If we're processing this frame we can use the
     * framelocked timestamp to keep things in sync.
     */
    now: () => frameData.isProcessing ? frameData.timestamp : time.now()
  };
};

// node_modules/framer-motion/dist/es/animation/animators/MainThreadAnimation.mjs
var generators = {
  decay: inertia,
  inertia,
  tween: keyframes,
  keyframes,
  spring
};
var percentToProgress = (percent2) => percent2 / 100;
var MainThreadAnimation = class extends BaseAnimation {
  constructor(options) {
    super(options);
    this.holdTime = null;
    this.cancelTime = null;
    this.currentTime = 0;
    this.playbackSpeed = 1;
    this.pendingPlayState = "running";
    this.startTime = null;
    this.state = "idle";
    this.stop = () => {
      this.resolver.cancel();
      this.isStopped = true;
      if (this.state === "idle")
        return;
      this.teardown();
      const { onStop } = this.options;
      onStop && onStop();
    };
    const { name, motionValue: motionValue2, element, keyframes: keyframes2 } = this.options;
    const KeyframeResolver$1 = (element === null || element === void 0 ? void 0 : element.KeyframeResolver) || KeyframeResolver;
    const onResolved = (resolvedKeyframes, finalKeyframe) => this.onKeyframesResolved(resolvedKeyframes, finalKeyframe);
    this.resolver = new KeyframeResolver$1(keyframes2, onResolved, name, motionValue2, element);
    this.resolver.scheduleResolve();
  }
  flatten() {
    super.flatten();
    if (this._resolved) {
      Object.assign(this._resolved, this.initPlayback(this._resolved.keyframes));
    }
  }
  initPlayback(keyframes$1) {
    const { type = "keyframes", repeat = 0, repeatDelay = 0, repeatType, velocity = 0 } = this.options;
    const generatorFactory = isGenerator(type) ? type : generators[type] || keyframes;
    let mapPercentToKeyframes;
    let mirroredGenerator;
    if (generatorFactory !== keyframes && typeof keyframes$1[0] !== "number") {
      if (false) {
        invariant(keyframes$1.length === 2, `Only two keyframes currently supported with spring and inertia animations. Trying to animate ${keyframes$1}`);
      }
      mapPercentToKeyframes = pipe(percentToProgress, mix(keyframes$1[0], keyframes$1[1]));
      keyframes$1 = [0, 100];
    }
    const generator = generatorFactory({ ...this.options, keyframes: keyframes$1 });
    if (repeatType === "mirror") {
      mirroredGenerator = generatorFactory({
        ...this.options,
        keyframes: [...keyframes$1].reverse(),
        velocity: -velocity
      });
    }
    if (generator.calculatedDuration === null) {
      generator.calculatedDuration = calcGeneratorDuration(generator);
    }
    const { calculatedDuration } = generator;
    const resolvedDuration = calculatedDuration + repeatDelay;
    const totalDuration = resolvedDuration * (repeat + 1) - repeatDelay;
    return {
      generator,
      mirroredGenerator,
      mapPercentToKeyframes,
      calculatedDuration,
      resolvedDuration,
      totalDuration
    };
  }
  onPostResolved() {
    const { autoplay = true } = this.options;
    this.play();
    if (this.pendingPlayState === "paused" || !autoplay) {
      this.pause();
    } else {
      this.state = this.pendingPlayState;
    }
  }
  tick(timestamp, sample = false) {
    const { resolved } = this;
    if (!resolved) {
      const { keyframes: keyframes3 } = this.options;
      return { done: true, value: keyframes3[keyframes3.length - 1] };
    }
    const { finalKeyframe, generator, mirroredGenerator, mapPercentToKeyframes, keyframes: keyframes2, calculatedDuration, totalDuration, resolvedDuration } = resolved;
    if (this.startTime === null)
      return generator.next(0);
    const { delay: delay2, repeat, repeatType, repeatDelay, onUpdate } = this.options;
    if (this.speed > 0) {
      this.startTime = Math.min(this.startTime, timestamp);
    } else if (this.speed < 0) {
      this.startTime = Math.min(timestamp - totalDuration / this.speed, this.startTime);
    }
    if (sample) {
      this.currentTime = timestamp;
    } else if (this.holdTime !== null) {
      this.currentTime = this.holdTime;
    } else {
      this.currentTime = Math.round(timestamp - this.startTime) * this.speed;
    }
    const timeWithoutDelay = this.currentTime - delay2 * (this.speed >= 0 ? 1 : -1);
    const isInDelayPhase = this.speed >= 0 ? timeWithoutDelay < 0 : timeWithoutDelay > totalDuration;
    this.currentTime = Math.max(timeWithoutDelay, 0);
    if (this.state === "finished" && this.holdTime === null) {
      this.currentTime = totalDuration;
    }
    let elapsed = this.currentTime;
    let frameGenerator = generator;
    if (repeat) {
      const progress2 = Math.min(this.currentTime, totalDuration) / resolvedDuration;
      let currentIteration = Math.floor(progress2);
      let iterationProgress = progress2 % 1;
      if (!iterationProgress && progress2 >= 1) {
        iterationProgress = 1;
      }
      iterationProgress === 1 && currentIteration--;
      currentIteration = Math.min(currentIteration, repeat + 1);
      const isOddIteration = Boolean(currentIteration % 2);
      if (isOddIteration) {
        if (repeatType === "reverse") {
          iterationProgress = 1 - iterationProgress;
          if (repeatDelay) {
            iterationProgress -= repeatDelay / resolvedDuration;
          }
        } else if (repeatType === "mirror") {
          frameGenerator = mirroredGenerator;
        }
      }
      elapsed = clamp(0, 1, iterationProgress) * resolvedDuration;
    }
    const state2 = isInDelayPhase ? { done: false, value: keyframes2[0] } : frameGenerator.next(elapsed);
    if (mapPercentToKeyframes) {
      state2.value = mapPercentToKeyframes(state2.value);
    }
    let { done } = state2;
    if (!isInDelayPhase && calculatedDuration !== null) {
      done = this.speed >= 0 ? this.currentTime >= totalDuration : this.currentTime <= 0;
    }
    const isAnimationFinished = this.holdTime === null && (this.state === "finished" || this.state === "running" && done);
    if (isAnimationFinished && finalKeyframe !== void 0) {
      state2.value = getFinalKeyframe(keyframes2, this.options, finalKeyframe);
    }
    if (onUpdate) {
      onUpdate(state2.value);
    }
    if (isAnimationFinished) {
      this.finish();
    }
    return state2;
  }
  get duration() {
    const { resolved } = this;
    return resolved ? millisecondsToSeconds(resolved.calculatedDuration) : 0;
  }
  get time() {
    return millisecondsToSeconds(this.currentTime);
  }
  set time(newTime) {
    newTime = secondsToMilliseconds(newTime);
    this.currentTime = newTime;
    if (this.holdTime !== null || this.speed === 0) {
      this.holdTime = newTime;
    } else if (this.driver) {
      this.startTime = this.driver.now() - newTime / this.speed;
    }
  }
  get speed() {
    return this.playbackSpeed;
  }
  set speed(newSpeed) {
    const hasChanged = this.playbackSpeed !== newSpeed;
    this.playbackSpeed = newSpeed;
    if (hasChanged) {
      this.time = millisecondsToSeconds(this.currentTime);
    }
  }
  play() {
    if (!this.resolver.isScheduled) {
      this.resolver.resume();
    }
    if (!this._resolved) {
      this.pendingPlayState = "running";
      return;
    }
    if (this.isStopped)
      return;
    const { driver = frameloopDriver, onPlay, startTime } = this.options;
    if (!this.driver) {
      this.driver = driver((timestamp) => this.tick(timestamp));
    }
    onPlay && onPlay();
    const now2 = this.driver.now();
    if (this.holdTime !== null) {
      this.startTime = now2 - this.holdTime;
    } else if (!this.startTime) {
      this.startTime = startTime !== null && startTime !== void 0 ? startTime : this.calcStartTime();
    } else if (this.state === "finished") {
      this.startTime = now2;
    }
    if (this.state === "finished") {
      this.updateFinishedPromise();
    }
    this.cancelTime = this.startTime;
    this.holdTime = null;
    this.state = "running";
    this.driver.start();
  }
  pause() {
    var _a;
    if (!this._resolved) {
      this.pendingPlayState = "paused";
      return;
    }
    this.state = "paused";
    this.holdTime = (_a = this.currentTime) !== null && _a !== void 0 ? _a : 0;
  }
  complete() {
    if (this.state !== "running") {
      this.play();
    }
    this.pendingPlayState = this.state = "finished";
    this.holdTime = null;
  }
  finish() {
    this.teardown();
    this.state = "finished";
    const { onComplete } = this.options;
    onComplete && onComplete();
  }
  cancel() {
    if (this.cancelTime !== null) {
      this.tick(this.cancelTime);
    }
    this.teardown();
    this.updateFinishedPromise();
  }
  teardown() {
    this.state = "idle";
    this.stopDriver();
    this.resolveFinishedPromise();
    this.updateFinishedPromise();
    this.startTime = this.cancelTime = null;
    this.resolver.cancel();
  }
  stopDriver() {
    if (!this.driver)
      return;
    this.driver.stop();
    this.driver = void 0;
  }
  sample(time2) {
    this.startTime = 0;
    return this.tick(time2, true);
  }
};
function animateValue(options) {
  return new MainThreadAnimation(options);
}

// node_modules/framer-motion/dist/es/animation/animators/utils/accelerated-values.mjs
var acceleratedValues = /* @__PURE__ */ new Set([
  "opacity",
  "clipPath",
  "filter",
  "transform"
  // TODO: Can be accelerated but currently disabled until https://issues.chromium.org/issues/41491098 is resolved
  // or until we implement support for linear() easing.
  // "background-color"
]);

// node_modules/framer-motion/dist/es/animation/animators/waapi/index.mjs
function startWaapiAnimation(element, valueName, keyframes2, { delay: delay2 = 0, duration = 300, repeat = 0, repeatType = "loop", ease: ease2 = "easeInOut", times } = {}) {
  const keyframeOptions = { [valueName]: keyframes2 };
  if (times)
    keyframeOptions.offset = times;
  const easing = mapEasingToNativeEasing(ease2, duration);
  if (Array.isArray(easing))
    keyframeOptions.easing = easing;
  return element.animate(keyframeOptions, {
    delay: delay2,
    duration,
    easing: !Array.isArray(easing) ? easing : "linear",
    fill: "both",
    iterations: repeat + 1,
    direction: repeatType === "reverse" ? "alternate" : "normal"
  });
}

// node_modules/framer-motion/dist/es/animation/animators/waapi/utils/supports-waapi.mjs
var supportsWaapi = /* @__PURE__ */ memo(() => Object.hasOwnProperty.call(Element.prototype, "animate"));

// node_modules/framer-motion/dist/es/animation/animators/AcceleratedAnimation.mjs
var sampleDelta = 10;
var maxDuration = 2e4;
function requiresPregeneratedKeyframes(options) {
  return isGenerator(options.type) || options.type === "spring" || !isWaapiSupportedEasing(options.ease);
}
function pregenerateKeyframes(keyframes2, options) {
  const sampleAnimation = new MainThreadAnimation({
    ...options,
    keyframes: keyframes2,
    repeat: 0,
    delay: 0,
    isGenerator: true
  });
  let state2 = { done: false, value: keyframes2[0] };
  const pregeneratedKeyframes = [];
  let t = 0;
  while (!state2.done && t < maxDuration) {
    state2 = sampleAnimation.sample(t);
    pregeneratedKeyframes.push(state2.value);
    t += sampleDelta;
  }
  return {
    times: void 0,
    keyframes: pregeneratedKeyframes,
    duration: t - sampleDelta,
    ease: "linear"
  };
}
var unsupportedEasingFunctions = {
  anticipate,
  backInOut,
  circInOut
};
function isUnsupportedEase(key) {
  return key in unsupportedEasingFunctions;
}
var AcceleratedAnimation = class extends BaseAnimation {
  constructor(options) {
    super(options);
    const { name, motionValue: motionValue2, element, keyframes: keyframes2 } = this.options;
    this.resolver = new DOMKeyframesResolver(keyframes2, (resolvedKeyframes, finalKeyframe) => this.onKeyframesResolved(resolvedKeyframes, finalKeyframe), name, motionValue2, element);
    this.resolver.scheduleResolve();
  }
  initPlayback(keyframes2, finalKeyframe) {
    let { duration = 300, times, ease: ease2, type, motionValue: motionValue2, name, startTime } = this.options;
    if (!motionValue2.owner || !motionValue2.owner.current) {
      return false;
    }
    if (typeof ease2 === "string" && supportsLinearEasing() && isUnsupportedEase(ease2)) {
      ease2 = unsupportedEasingFunctions[ease2];
    }
    if (requiresPregeneratedKeyframes(this.options)) {
      const { onComplete, onUpdate, motionValue: motionValue3, element, ...options } = this.options;
      const pregeneratedAnimation = pregenerateKeyframes(keyframes2, options);
      keyframes2 = pregeneratedAnimation.keyframes;
      if (keyframes2.length === 1) {
        keyframes2[1] = keyframes2[0];
      }
      duration = pregeneratedAnimation.duration;
      times = pregeneratedAnimation.times;
      ease2 = pregeneratedAnimation.ease;
      type = "keyframes";
    }
    const animation = startWaapiAnimation(motionValue2.owner.current, name, keyframes2, { ...this.options, duration, times, ease: ease2 });
    animation.startTime = startTime !== null && startTime !== void 0 ? startTime : this.calcStartTime();
    if (this.pendingTimeline) {
      attachTimeline(animation, this.pendingTimeline);
      this.pendingTimeline = void 0;
    } else {
      animation.onfinish = () => {
        const { onComplete } = this.options;
        motionValue2.set(getFinalKeyframe(keyframes2, this.options, finalKeyframe));
        onComplete && onComplete();
        this.cancel();
        this.resolveFinishedPromise();
      };
    }
    return {
      animation,
      duration,
      times,
      type,
      ease: ease2,
      keyframes: keyframes2
    };
  }
  get duration() {
    const { resolved } = this;
    if (!resolved)
      return 0;
    const { duration } = resolved;
    return millisecondsToSeconds(duration);
  }
  get time() {
    const { resolved } = this;
    if (!resolved)
      return 0;
    const { animation } = resolved;
    return millisecondsToSeconds(animation.currentTime || 0);
  }
  set time(newTime) {
    const { resolved } = this;
    if (!resolved)
      return;
    const { animation } = resolved;
    animation.currentTime = secondsToMilliseconds(newTime);
  }
  get speed() {
    const { resolved } = this;
    if (!resolved)
      return 1;
    const { animation } = resolved;
    return animation.playbackRate;
  }
  set speed(newSpeed) {
    const { resolved } = this;
    if (!resolved)
      return;
    const { animation } = resolved;
    animation.playbackRate = newSpeed;
  }
  get state() {
    const { resolved } = this;
    if (!resolved)
      return "idle";
    const { animation } = resolved;
    return animation.playState;
  }
  get startTime() {
    const { resolved } = this;
    if (!resolved)
      return null;
    const { animation } = resolved;
    return animation.startTime;
  }
  /**
   * Replace the default DocumentTimeline with another AnimationTimeline.
   * Currently used for scroll animations.
   */
  attachTimeline(timeline) {
    if (!this._resolved) {
      this.pendingTimeline = timeline;
    } else {
      const { resolved } = this;
      if (!resolved)
        return noop;
      const { animation } = resolved;
      attachTimeline(animation, timeline);
    }
    return noop;
  }
  play() {
    if (this.isStopped)
      return;
    const { resolved } = this;
    if (!resolved)
      return;
    const { animation } = resolved;
    if (animation.playState === "finished") {
      this.updateFinishedPromise();
    }
    animation.play();
  }
  pause() {
    const { resolved } = this;
    if (!resolved)
      return;
    const { animation } = resolved;
    animation.pause();
  }
  stop() {
    this.resolver.cancel();
    this.isStopped = true;
    if (this.state === "idle")
      return;
    this.resolveFinishedPromise();
    this.updateFinishedPromise();
    const { resolved } = this;
    if (!resolved)
      return;
    const { animation, keyframes: keyframes2, duration, type, ease: ease2, times } = resolved;
    if (animation.playState === "idle" || animation.playState === "finished") {
      return;
    }
    if (this.time) {
      const { motionValue: motionValue2, onUpdate, onComplete, element, ...options } = this.options;
      const sampleAnimation = new MainThreadAnimation({
        ...options,
        keyframes: keyframes2,
        duration,
        type,
        ease: ease2,
        times,
        isGenerator: true
      });
      const sampleTime = secondsToMilliseconds(this.time);
      motionValue2.setWithVelocity(sampleAnimation.sample(sampleTime - sampleDelta).value, sampleAnimation.sample(sampleTime).value, sampleDelta);
    }
    const { onStop } = this.options;
    onStop && onStop();
    this.cancel();
  }
  complete() {
    const { resolved } = this;
    if (!resolved)
      return;
    resolved.animation.finish();
  }
  cancel() {
    const { resolved } = this;
    if (!resolved)
      return;
    resolved.animation.cancel();
  }
  static supports(options) {
    const { motionValue: motionValue2, name, repeatDelay, repeatType, damping, type } = options;
    if (!motionValue2 || !motionValue2.owner || !(motionValue2.owner.current instanceof HTMLElement)) {
      return false;
    }
    const { onUpdate, transformTemplate } = motionValue2.owner.getProps();
    return supportsWaapi() && name && acceleratedValues.has(name) && /**
     * If we're outputting values to onUpdate then we can't use WAAPI as there's
     * no way to read the value from WAAPI every frame.
     */
    !onUpdate && !transformTemplate && !repeatDelay && repeatType !== "mirror" && damping !== 0 && type !== "inertia";
  }
};

// node_modules/framer-motion/dist/es/animation/utils/default-transitions.mjs
var underDampedSpring = {
  type: "spring",
  stiffness: 500,
  damping: 25,
  restSpeed: 10
};
var criticallyDampedSpring = (target) => ({
  type: "spring",
  stiffness: 550,
  damping: target === 0 ? 2 * Math.sqrt(550) : 30,
  restSpeed: 10
});
var keyframesTransition = {
  type: "keyframes",
  duration: 0.8
};
var ease = {
  type: "keyframes",
  ease: [0.25, 0.1, 0.35, 1],
  duration: 0.3
};
var getDefaultTransition = (valueKey, { keyframes: keyframes2 }) => {
  if (keyframes2.length > 2) {
    return keyframesTransition;
  } else if (transformProps.has(valueKey)) {
    return valueKey.startsWith("scale") ? criticallyDampedSpring(keyframes2[1]) : underDampedSpring;
  }
  return ease;
};

// node_modules/framer-motion/dist/es/animation/utils/is-transition-defined.mjs
function isTransitionDefined({ when, delay: _delay, delayChildren, staggerChildren, staggerDirection, repeat, repeatType, repeatDelay, from, elapsed, ...transition }) {
  return !!Object.keys(transition).length;
}

// node_modules/framer-motion/dist/es/animation/interfaces/motion-value.mjs
var animateMotionValue = (name, value, target, transition = {}, element, isHandoff) => (onComplete) => {
  const valueTransition = getValueTransition(transition, name) || {};
  const delay2 = valueTransition.delay || transition.delay || 0;
  let { elapsed = 0 } = transition;
  elapsed = elapsed - secondsToMilliseconds(delay2);
  let options = {
    keyframes: Array.isArray(target) ? target : [null, target],
    ease: "easeOut",
    velocity: value.getVelocity(),
    ...valueTransition,
    delay: -elapsed,
    onUpdate: (v) => {
      value.set(v);
      valueTransition.onUpdate && valueTransition.onUpdate(v);
    },
    onComplete: () => {
      onComplete();
      valueTransition.onComplete && valueTransition.onComplete();
    },
    name,
    motionValue: value,
    element: isHandoff ? void 0 : element
  };
  if (!isTransitionDefined(valueTransition)) {
    options = {
      ...options,
      ...getDefaultTransition(name, options)
    };
  }
  if (options.duration) {
    options.duration = secondsToMilliseconds(options.duration);
  }
  if (options.repeatDelay) {
    options.repeatDelay = secondsToMilliseconds(options.repeatDelay);
  }
  if (options.from !== void 0) {
    options.keyframes[0] = options.from;
  }
  let shouldSkip = false;
  if (options.type === false || options.duration === 0 && !options.repeatDelay) {
    options.duration = 0;
    if (options.delay === 0) {
      shouldSkip = true;
    }
  }
  if (instantAnimationState.current || MotionGlobalConfig.skipAnimations) {
    shouldSkip = true;
    options.duration = 0;
    options.delay = 0;
  }
  if (shouldSkip && !isHandoff && value.get() !== void 0) {
    const finalKeyframe = getFinalKeyframe(options.keyframes, valueTransition);
    if (finalKeyframe !== void 0) {
      frame.update(() => {
        options.onUpdate(finalKeyframe);
        options.onComplete();
      });
      return new GroupPlaybackControls([]);
    }
  }
  if (!isHandoff && AcceleratedAnimation.supports(options)) {
    return new AcceleratedAnimation(options);
  } else {
    return new MainThreadAnimation(options);
  }
};

// node_modules/framer-motion/dist/es/animation/interfaces/visual-element-target.mjs
function shouldBlockAnimation({ protectedKeys, needsAnimating }, key) {
  const shouldBlock = protectedKeys.hasOwnProperty(key) && needsAnimating[key] !== true;
  needsAnimating[key] = false;
  return shouldBlock;
}
function animateTarget(visualElement, targetAndTransition, { delay: delay2 = 0, transitionOverride, type } = {}) {
  var _a;
  let { transition = visualElement.getDefaultTransition(), transitionEnd, ...target } = targetAndTransition;
  if (transitionOverride)
    transition = transitionOverride;
  const animations2 = [];
  const animationTypeState = type && visualElement.animationState && visualElement.animationState.getState()[type];
  for (const key in target) {
    const value = visualElement.getValue(key, (_a = visualElement.latestValues[key]) !== null && _a !== void 0 ? _a : null);
    const valueTarget = target[key];
    if (valueTarget === void 0 || animationTypeState && shouldBlockAnimation(animationTypeState, key)) {
      continue;
    }
    const valueTransition = {
      delay: delay2,
      ...getValueTransition(transition || {}, key)
    };
    let isHandoff = false;
    if (window.MotionHandoffAnimation) {
      const appearId = getOptimisedAppearId(visualElement);
      if (appearId) {
        const startTime = window.MotionHandoffAnimation(appearId, key, frame);
        if (startTime !== null) {
          valueTransition.startTime = startTime;
          isHandoff = true;
        }
      }
    }
    addValueToWillChange(visualElement, key);
    value.start(animateMotionValue(key, value, valueTarget, visualElement.shouldReduceMotion && positionalKeys.has(key) ? { type: false } : valueTransition, visualElement, isHandoff));
    const animation = value.animation;
    if (animation) {
      animations2.push(animation);
    }
  }
  if (transitionEnd) {
    Promise.all(animations2).then(() => {
      frame.update(() => {
        transitionEnd && setTarget(visualElement, transitionEnd);
      });
    });
  }
  return animations2;
}

// node_modules/framer-motion/dist/es/animation/interfaces/visual-element-variant.mjs
function animateVariant(visualElement, variant, options = {}) {
  var _a;
  const resolved = resolveVariant(visualElement, variant, options.type === "exit" ? (_a = visualElement.presenceContext) === null || _a === void 0 ? void 0 : _a.custom : void 0);
  let { transition = visualElement.getDefaultTransition() || {} } = resolved || {};
  if (options.transitionOverride) {
    transition = options.transitionOverride;
  }
  const getAnimation = resolved ? () => Promise.all(animateTarget(visualElement, resolved, options)) : () => Promise.resolve();
  const getChildAnimations = visualElement.variantChildren && visualElement.variantChildren.size ? (forwardDelay = 0) => {
    const { delayChildren = 0, staggerChildren, staggerDirection } = transition;
    return animateChildren(visualElement, variant, delayChildren + forwardDelay, staggerChildren, staggerDirection, options);
  } : () => Promise.resolve();
  const { when } = transition;
  if (when) {
    const [first, last] = when === "beforeChildren" ? [getAnimation, getChildAnimations] : [getChildAnimations, getAnimation];
    return first().then(() => last());
  } else {
    return Promise.all([getAnimation(), getChildAnimations(options.delay)]);
  }
}
function animateChildren(visualElement, variant, delayChildren = 0, staggerChildren = 0, staggerDirection = 1, options) {
  const animations2 = [];
  const maxStaggerDuration = (visualElement.variantChildren.size - 1) * staggerChildren;
  const generateStaggerDuration = staggerDirection === 1 ? (i = 0) => i * staggerChildren : (i = 0) => maxStaggerDuration - i * staggerChildren;
  Array.from(visualElement.variantChildren).sort(sortByTreeOrder).forEach((child, i) => {
    child.notify("AnimationStart", variant);
    animations2.push(animateVariant(child, variant, {
      ...options,
      delay: delayChildren + generateStaggerDuration(i)
    }).then(() => child.notify("AnimationComplete", variant)));
  });
  return Promise.all(animations2);
}
function sortByTreeOrder(a, b) {
  return a.sortNodePosition(b);
}

// node_modules/framer-motion/dist/es/animation/interfaces/visual-element.mjs
function animateVisualElement(visualElement, definition, options = {}) {
  visualElement.notify("AnimationStart", definition);
  let animation;
  if (Array.isArray(definition)) {
    const animations2 = definition.map((variant) => animateVariant(visualElement, variant, options));
    animation = Promise.all(animations2);
  } else if (typeof definition === "string") {
    animation = animateVariant(visualElement, definition, options);
  } else {
    const resolvedDefinition = typeof definition === "function" ? resolveVariant(visualElement, definition, options.custom) : definition;
    animation = Promise.all(animateTarget(visualElement, resolvedDefinition, options));
  }
  return animation.then(() => {
    visualElement.notify("AnimationComplete", definition);
  });
}

// node_modules/framer-motion/dist/es/render/utils/get-variant-context.mjs
var numVariantProps = variantProps.length;
function getVariantContext(visualElement) {
  if (!visualElement)
    return void 0;
  if (!visualElement.isControllingVariants) {
    const context2 = visualElement.parent ? getVariantContext(visualElement.parent) || {} : {};
    if (visualElement.props.initial !== void 0) {
      context2.initial = visualElement.props.initial;
    }
    return context2;
  }
  const context = {};
  for (let i = 0; i < numVariantProps; i++) {
    const name = variantProps[i];
    const prop = visualElement.props[name];
    if (isVariantLabel(prop) || prop === false) {
      context[name] = prop;
    }
  }
  return context;
}

// node_modules/framer-motion/dist/es/render/utils/animation-state.mjs
var reversePriorityOrder = [...variantPriorityOrder].reverse();
var numAnimationTypes = variantPriorityOrder.length;
function animateList(visualElement) {
  return (animations2) => Promise.all(animations2.map(({ animation, options }) => animateVisualElement(visualElement, animation, options)));
}
function createAnimationState(visualElement) {
  let animate2 = animateList(visualElement);
  let state2 = createState();
  let isInitialRender = true;
  const buildResolvedTypeValues = (type) => (acc, definition) => {
    var _a;
    const resolved = resolveVariant(visualElement, definition, type === "exit" ? (_a = visualElement.presenceContext) === null || _a === void 0 ? void 0 : _a.custom : void 0);
    if (resolved) {
      const { transition, transitionEnd, ...target } = resolved;
      acc = { ...acc, ...target, ...transitionEnd };
    }
    return acc;
  };
  function setAnimateFunction(makeAnimator) {
    animate2 = makeAnimator(visualElement);
  }
  function animateChanges(changedActiveType) {
    const { props } = visualElement;
    const context = getVariantContext(visualElement.parent) || {};
    const animations2 = [];
    const removedKeys = /* @__PURE__ */ new Set();
    let encounteredKeys = {};
    let removedVariantIndex = Infinity;
    for (let i = 0; i < numAnimationTypes; i++) {
      const type = reversePriorityOrder[i];
      const typeState = state2[type];
      const prop = props[type] !== void 0 ? props[type] : context[type];
      const propIsVariant = isVariantLabel(prop);
      const activeDelta = type === changedActiveType ? typeState.isActive : null;
      if (activeDelta === false)
        removedVariantIndex = i;
      let isInherited = prop === context[type] && prop !== props[type] && propIsVariant;
      if (isInherited && isInitialRender && visualElement.manuallyAnimateOnMount) {
        isInherited = false;
      }
      typeState.protectedKeys = { ...encounteredKeys };
      if (
        // If it isn't active and hasn't *just* been set as inactive
        !typeState.isActive && activeDelta === null || // If we didn't and don't have any defined prop for this animation type
        !prop && !typeState.prevProp || // Or if the prop doesn't define an animation
        isAnimationControls(prop) || typeof prop === "boolean"
      ) {
        continue;
      }
      const variantDidChange = checkVariantsDidChange(typeState.prevProp, prop);
      let shouldAnimateType = variantDidChange || // If we're making this variant active, we want to always make it active
      type === changedActiveType && typeState.isActive && !isInherited && propIsVariant || // If we removed a higher-priority variant (i is in reverse order)
      i > removedVariantIndex && propIsVariant;
      let handledRemovedValues = false;
      const definitionList = Array.isArray(prop) ? prop : [prop];
      let resolvedValues = definitionList.reduce(buildResolvedTypeValues(type), {});
      if (activeDelta === false)
        resolvedValues = {};
      const { prevResolvedValues = {} } = typeState;
      const allKeys = {
        ...prevResolvedValues,
        ...resolvedValues
      };
      const markToAnimate = (key) => {
        shouldAnimateType = true;
        if (removedKeys.has(key)) {
          handledRemovedValues = true;
          removedKeys.delete(key);
        }
        typeState.needsAnimating[key] = true;
        const motionValue2 = visualElement.getValue(key);
        if (motionValue2)
          motionValue2.liveStyle = false;
      };
      for (const key in allKeys) {
        const next = resolvedValues[key];
        const prev = prevResolvedValues[key];
        if (encounteredKeys.hasOwnProperty(key))
          continue;
        let valueHasChanged = false;
        if (isKeyframesTarget(next) && isKeyframesTarget(prev)) {
          valueHasChanged = !shallowCompare(next, prev);
        } else {
          valueHasChanged = next !== prev;
        }
        if (valueHasChanged) {
          if (next !== void 0 && next !== null) {
            markToAnimate(key);
          } else {
            removedKeys.add(key);
          }
        } else if (next !== void 0 && removedKeys.has(key)) {
          markToAnimate(key);
        } else {
          typeState.protectedKeys[key] = true;
        }
      }
      typeState.prevProp = prop;
      typeState.prevResolvedValues = resolvedValues;
      if (typeState.isActive) {
        encounteredKeys = { ...encounteredKeys, ...resolvedValues };
      }
      if (isInitialRender && visualElement.blockInitialAnimation) {
        shouldAnimateType = false;
      }
      const willAnimateViaParent = isInherited && variantDidChange;
      const needsAnimating = !willAnimateViaParent || handledRemovedValues;
      if (shouldAnimateType && needsAnimating) {
        animations2.push(...definitionList.map((animation) => ({
          animation,
          options: { type }
        })));
      }
    }
    if (removedKeys.size) {
      const fallbackAnimation = {};
      removedKeys.forEach((key) => {
        const fallbackTarget = visualElement.getBaseTarget(key);
        const motionValue2 = visualElement.getValue(key);
        if (motionValue2)
          motionValue2.liveStyle = true;
        fallbackAnimation[key] = fallbackTarget !== null && fallbackTarget !== void 0 ? fallbackTarget : null;
      });
      animations2.push({ animation: fallbackAnimation });
    }
    let shouldAnimate = Boolean(animations2.length);
    if (isInitialRender && (props.initial === false || props.initial === props.animate) && !visualElement.manuallyAnimateOnMount) {
      shouldAnimate = false;
    }
    isInitialRender = false;
    return shouldAnimate ? animate2(animations2) : Promise.resolve();
  }
  function setActive(type, isActive) {
    var _a;
    if (state2[type].isActive === isActive)
      return Promise.resolve();
    (_a = visualElement.variantChildren) === null || _a === void 0 ? void 0 : _a.forEach((child) => {
      var _a2;
      return (_a2 = child.animationState) === null || _a2 === void 0 ? void 0 : _a2.setActive(type, isActive);
    });
    state2[type].isActive = isActive;
    const animations2 = animateChanges(type);
    for (const key in state2) {
      state2[key].protectedKeys = {};
    }
    return animations2;
  }
  return {
    animateChanges,
    setActive,
    setAnimateFunction,
    getState: () => state2,
    reset: () => {
      state2 = createState();
      isInitialRender = true;
    }
  };
}
function checkVariantsDidChange(prev, next) {
  if (typeof next === "string") {
    return next !== prev;
  } else if (Array.isArray(next)) {
    return !shallowCompare(next, prev);
  }
  return false;
}
function createTypeState(isActive = false) {
  return {
    isActive,
    protectedKeys: {},
    needsAnimating: {},
    prevResolvedValues: {}
  };
}
function createState() {
  return {
    animate: createTypeState(true),
    whileInView: createTypeState(),
    whileHover: createTypeState(),
    whileTap: createTypeState(),
    whileDrag: createTypeState(),
    whileFocus: createTypeState(),
    exit: createTypeState()
  };
}

// node_modules/framer-motion/dist/es/motion/features/Feature.mjs
var Feature = class {
  constructor(node) {
    this.isMounted = false;
    this.node = node;
  }
  update() {
  }
};

// node_modules/framer-motion/dist/es/motion/features/animation/index.mjs
var AnimationFeature = class extends Feature {
  /**
   * We dynamically generate the AnimationState manager as it contains a reference
   * to the underlying animation library. We only want to load that if we load this,
   * so people can optionally code split it out using the `m` component.
   */
  constructor(node) {
    super(node);
    node.animationState || (node.animationState = createAnimationState(node));
  }
  updateAnimationControlsSubscription() {
    const { animate: animate2 } = this.node.getProps();
    if (isAnimationControls(animate2)) {
      this.unmountControls = animate2.subscribe(this.node);
    }
  }
  /**
   * Subscribe any provided AnimationControls to the component's VisualElement
   */
  mount() {
    this.updateAnimationControlsSubscription();
  }
  update() {
    const { animate: animate2 } = this.node.getProps();
    const { animate: prevAnimate } = this.node.prevProps || {};
    if (animate2 !== prevAnimate) {
      this.updateAnimationControlsSubscription();
    }
  }
  unmount() {
    var _a;
    this.node.animationState.reset();
    (_a = this.unmountControls) === null || _a === void 0 ? void 0 : _a.call(this);
  }
};

// node_modules/framer-motion/dist/es/motion/features/animation/exit.mjs
var id = 0;
var ExitAnimationFeature = class extends Feature {
  constructor() {
    super(...arguments);
    this.id = id++;
  }
  update() {
    if (!this.node.presenceContext)
      return;
    const { isPresent: isPresent2, onExitComplete } = this.node.presenceContext;
    const { isPresent: prevIsPresent } = this.node.prevPresenceContext || {};
    if (!this.node.animationState || isPresent2 === prevIsPresent) {
      return;
    }
    const exitAnimation = this.node.animationState.setActive("exit", !isPresent2);
    if (onExitComplete && !isPresent2) {
      exitAnimation.then(() => onExitComplete(this.id));
    }
  }
  mount() {
    const { register } = this.node.presenceContext || {};
    if (register) {
      this.unmount = register(this.id);
    }
  }
  unmount() {
  }
};

// node_modules/framer-motion/dist/es/motion/features/animations.mjs
var animations = {
  animation: {
    Feature: AnimationFeature
  },
  exit: {
    Feature: ExitAnimationFeature
  }
};

// node_modules/framer-motion/dist/es/events/add-dom-event.mjs
function addDomEvent(target, eventName, handler, options = { passive: true }) {
  target.addEventListener(eventName, handler, options);
  return () => target.removeEventListener(eventName, handler);
}

// node_modules/framer-motion/dist/es/events/event-info.mjs
function extractEventInfo(event) {
  return {
    point: {
      x: event.pageX,
      y: event.pageY
    }
  };
}
var addPointerInfo = (handler) => {
  return (event) => isPrimaryPointer(event) && handler(event, extractEventInfo(event));
};

// node_modules/framer-motion/dist/es/events/add-pointer-event.mjs
function addPointerEvent(target, eventName, handler, options) {
  return addDomEvent(target, eventName, addPointerInfo(handler), options);
}

// node_modules/framer-motion/dist/es/utils/distance.mjs
var distance = (a, b) => Math.abs(a - b);
function distance2D(a, b) {
  const xDelta = distance(a.x, b.x);
  const yDelta = distance(a.y, b.y);
  return Math.sqrt(xDelta ** 2 + yDelta ** 2);
}

// node_modules/framer-motion/dist/es/gestures/pan/PanSession.mjs
var PanSession = class {
  constructor(event, handlers, { transformPagePoint, contextWindow, dragSnapToOrigin = false } = {}) {
    this.startEvent = null;
    this.lastMoveEvent = null;
    this.lastMoveEventInfo = null;
    this.handlers = {};
    this.contextWindow = window;
    this.updatePoint = () => {
      if (!(this.lastMoveEvent && this.lastMoveEventInfo))
        return;
      const info2 = getPanInfo(this.lastMoveEventInfo, this.history);
      const isPanStarted = this.startEvent !== null;
      const isDistancePastThreshold = distance2D(info2.offset, { x: 0, y: 0 }) >= 3;
      if (!isPanStarted && !isDistancePastThreshold)
        return;
      const { point: point3 } = info2;
      const { timestamp: timestamp2 } = frameData;
      this.history.push({ ...point3, timestamp: timestamp2 });
      const { onStart, onMove } = this.handlers;
      if (!isPanStarted) {
        onStart && onStart(this.lastMoveEvent, info2);
        this.startEvent = this.lastMoveEvent;
      }
      onMove && onMove(this.lastMoveEvent, info2);
    };
    this.handlePointerMove = (event2, info2) => {
      this.lastMoveEvent = event2;
      this.lastMoveEventInfo = transformPoint(info2, this.transformPagePoint);
      frame.update(this.updatePoint, true);
    };
    this.handlePointerUp = (event2, info2) => {
      this.end();
      const { onEnd, onSessionEnd, resumeAnimation } = this.handlers;
      if (this.dragSnapToOrigin)
        resumeAnimation && resumeAnimation();
      if (!(this.lastMoveEvent && this.lastMoveEventInfo))
        return;
      const panInfo = getPanInfo(event2.type === "pointercancel" ? this.lastMoveEventInfo : transformPoint(info2, this.transformPagePoint), this.history);
      if (this.startEvent && onEnd) {
        onEnd(event2, panInfo);
      }
      onSessionEnd && onSessionEnd(event2, panInfo);
    };
    if (!isPrimaryPointer(event))
      return;
    this.dragSnapToOrigin = dragSnapToOrigin;
    this.handlers = handlers;
    this.transformPagePoint = transformPagePoint;
    this.contextWindow = contextWindow || window;
    const info = extractEventInfo(event);
    const initialInfo = transformPoint(info, this.transformPagePoint);
    const { point: point2 } = initialInfo;
    const { timestamp } = frameData;
    this.history = [{ ...point2, timestamp }];
    const { onSessionStart } = handlers;
    onSessionStart && onSessionStart(event, getPanInfo(initialInfo, this.history));
    this.removeListeners = pipe(addPointerEvent(this.contextWindow, "pointermove", this.handlePointerMove), addPointerEvent(this.contextWindow, "pointerup", this.handlePointerUp), addPointerEvent(this.contextWindow, "pointercancel", this.handlePointerUp));
  }
  updateHandlers(handlers) {
    this.handlers = handlers;
  }
  end() {
    this.removeListeners && this.removeListeners();
    cancelFrame(this.updatePoint);
  }
};
function transformPoint(info, transformPagePoint) {
  return transformPagePoint ? { point: transformPagePoint(info.point) } : info;
}
function subtractPoint(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}
function getPanInfo({ point: point2 }, history) {
  return {
    point: point2,
    delta: subtractPoint(point2, lastDevicePoint(history)),
    offset: subtractPoint(point2, startDevicePoint(history)),
    velocity: getVelocity(history, 0.1)
  };
}
function startDevicePoint(history) {
  return history[0];
}
function lastDevicePoint(history) {
  return history[history.length - 1];
}
function getVelocity(history, timeDelta) {
  if (history.length < 2) {
    return { x: 0, y: 0 };
  }
  let i = history.length - 1;
  let timestampedPoint = null;
  const lastPoint = lastDevicePoint(history);
  while (i >= 0) {
    timestampedPoint = history[i];
    if (lastPoint.timestamp - timestampedPoint.timestamp > secondsToMilliseconds(timeDelta)) {
      break;
    }
    i--;
  }
  if (!timestampedPoint) {
    return { x: 0, y: 0 };
  }
  const time2 = millisecondsToSeconds(lastPoint.timestamp - timestampedPoint.timestamp);
  if (time2 === 0) {
    return { x: 0, y: 0 };
  }
  const currentVelocity = {
    x: (lastPoint.x - timestampedPoint.x) / time2,
    y: (lastPoint.y - timestampedPoint.y) / time2
  };
  if (currentVelocity.x === Infinity) {
    currentVelocity.x = 0;
  }
  if (currentVelocity.y === Infinity) {
    currentVelocity.y = 0;
  }
  return currentVelocity;
}

// node_modules/framer-motion/dist/es/projection/geometry/delta-calc.mjs
var SCALE_PRECISION = 1e-4;
var SCALE_MIN = 1 - SCALE_PRECISION;
var SCALE_MAX = 1 + SCALE_PRECISION;
var TRANSLATE_PRECISION = 0.01;
var TRANSLATE_MIN = 0 - TRANSLATE_PRECISION;
var TRANSLATE_MAX = 0 + TRANSLATE_PRECISION;
function calcLength(axis) {
  return axis.max - axis.min;
}
function isNear(value, target, maxDistance) {
  return Math.abs(value - target) <= maxDistance;
}
function calcAxisDelta(delta, source, target, origin = 0.5) {
  delta.origin = origin;
  delta.originPoint = mixNumber(source.min, source.max, delta.origin);
  delta.scale = calcLength(target) / calcLength(source);
  delta.translate = mixNumber(target.min, target.max, delta.origin) - delta.originPoint;
  if (delta.scale >= SCALE_MIN && delta.scale <= SCALE_MAX || isNaN(delta.scale)) {
    delta.scale = 1;
  }
  if (delta.translate >= TRANSLATE_MIN && delta.translate <= TRANSLATE_MAX || isNaN(delta.translate)) {
    delta.translate = 0;
  }
}
function calcBoxDelta(delta, source, target, origin) {
  calcAxisDelta(delta.x, source.x, target.x, origin ? origin.originX : void 0);
  calcAxisDelta(delta.y, source.y, target.y, origin ? origin.originY : void 0);
}
function calcRelativeAxis(target, relative, parent) {
  target.min = parent.min + relative.min;
  target.max = target.min + calcLength(relative);
}
function calcRelativeBox(target, relative, parent) {
  calcRelativeAxis(target.x, relative.x, parent.x);
  calcRelativeAxis(target.y, relative.y, parent.y);
}
function calcRelativeAxisPosition(target, layout2, parent) {
  target.min = layout2.min - parent.min;
  target.max = target.min + calcLength(layout2);
}
function calcRelativePosition(target, layout2, parent) {
  calcRelativeAxisPosition(target.x, layout2.x, parent.x);
  calcRelativeAxisPosition(target.y, layout2.y, parent.y);
}

// node_modules/framer-motion/dist/es/gestures/drag/utils/constraints.mjs
function applyConstraints(point2, { min, max }, elastic) {
  if (min !== void 0 && point2 < min) {
    point2 = elastic ? mixNumber(min, point2, elastic.min) : Math.max(point2, min);
  } else if (max !== void 0 && point2 > max) {
    point2 = elastic ? mixNumber(max, point2, elastic.max) : Math.min(point2, max);
  }
  return point2;
}
function calcRelativeAxisConstraints(axis, min, max) {
  return {
    min: min !== void 0 ? axis.min + min : void 0,
    max: max !== void 0 ? axis.max + max - (axis.max - axis.min) : void 0
  };
}
function calcRelativeConstraints(layoutBox, { top, left, bottom, right }) {
  return {
    x: calcRelativeAxisConstraints(layoutBox.x, left, right),
    y: calcRelativeAxisConstraints(layoutBox.y, top, bottom)
  };
}
function calcViewportAxisConstraints(layoutAxis, constraintsAxis) {
  let min = constraintsAxis.min - layoutAxis.min;
  let max = constraintsAxis.max - layoutAxis.max;
  if (constraintsAxis.max - constraintsAxis.min < layoutAxis.max - layoutAxis.min) {
    [min, max] = [max, min];
  }
  return { min, max };
}
function calcViewportConstraints(layoutBox, constraintsBox) {
  return {
    x: calcViewportAxisConstraints(layoutBox.x, constraintsBox.x),
    y: calcViewportAxisConstraints(layoutBox.y, constraintsBox.y)
  };
}
function calcOrigin2(source, target) {
  let origin = 0.5;
  const sourceLength = calcLength(source);
  const targetLength = calcLength(target);
  if (targetLength > sourceLength) {
    origin = progress(target.min, target.max - sourceLength, source.min);
  } else if (sourceLength > targetLength) {
    origin = progress(source.min, source.max - targetLength, target.min);
  }
  return clamp(0, 1, origin);
}
function rebaseAxisConstraints(layout2, constraints) {
  const relativeConstraints = {};
  if (constraints.min !== void 0) {
    relativeConstraints.min = constraints.min - layout2.min;
  }
  if (constraints.max !== void 0) {
    relativeConstraints.max = constraints.max - layout2.min;
  }
  return relativeConstraints;
}
var defaultElastic = 0.35;
function resolveDragElastic(dragElastic = defaultElastic) {
  if (dragElastic === false) {
    dragElastic = 0;
  } else if (dragElastic === true) {
    dragElastic = defaultElastic;
  }
  return {
    x: resolveAxisElastic(dragElastic, "left", "right"),
    y: resolveAxisElastic(dragElastic, "top", "bottom")
  };
}
function resolveAxisElastic(dragElastic, minLabel, maxLabel) {
  return {
    min: resolvePointElastic(dragElastic, minLabel),
    max: resolvePointElastic(dragElastic, maxLabel)
  };
}
function resolvePointElastic(dragElastic, label) {
  return typeof dragElastic === "number" ? dragElastic : dragElastic[label] || 0;
}

// node_modules/framer-motion/dist/es/projection/geometry/models.mjs
var createAxisDelta = () => ({
  translate: 0,
  scale: 1,
  origin: 0,
  originPoint: 0
});
var createDelta = () => ({
  x: createAxisDelta(),
  y: createAxisDelta()
});
var createAxis = () => ({ min: 0, max: 0 });
var createBox = () => ({
  x: createAxis(),
  y: createAxis()
});

// node_modules/framer-motion/dist/es/projection/utils/each-axis.mjs
function eachAxis(callback) {
  return [callback("x"), callback("y")];
}

// node_modules/framer-motion/dist/es/projection/geometry/conversion.mjs
function convertBoundingBoxToBox({ top, left, right, bottom }) {
  return {
    x: { min: left, max: right },
    y: { min: top, max: bottom }
  };
}
function convertBoxToBoundingBox({ x, y }) {
  return { top: y.min, right: x.max, bottom: y.max, left: x.min };
}
function transformBoxPoints(point2, transformPoint2) {
  if (!transformPoint2)
    return point2;
  const topLeft = transformPoint2({ x: point2.left, y: point2.top });
  const bottomRight = transformPoint2({ x: point2.right, y: point2.bottom });
  return {
    top: topLeft.y,
    left: topLeft.x,
    bottom: bottomRight.y,
    right: bottomRight.x
  };
}

// node_modules/framer-motion/dist/es/projection/utils/has-transform.mjs
function isIdentityScale(scale2) {
  return scale2 === void 0 || scale2 === 1;
}
function hasScale({ scale: scale2, scaleX, scaleY }) {
  return !isIdentityScale(scale2) || !isIdentityScale(scaleX) || !isIdentityScale(scaleY);
}
function hasTransform(values) {
  return hasScale(values) || has2DTranslate(values) || values.z || values.rotate || values.rotateX || values.rotateY || values.skewX || values.skewY;
}
function has2DTranslate(values) {
  return is2DTranslate(values.x) || is2DTranslate(values.y);
}
function is2DTranslate(value) {
  return value && value !== "0%";
}

// node_modules/framer-motion/dist/es/projection/geometry/delta-apply.mjs
function scalePoint(point2, scale2, originPoint) {
  const distanceFromOrigin = point2 - originPoint;
  const scaled = scale2 * distanceFromOrigin;
  return originPoint + scaled;
}
function applyPointDelta(point2, translate, scale2, originPoint, boxScale) {
  if (boxScale !== void 0) {
    point2 = scalePoint(point2, boxScale, originPoint);
  }
  return scalePoint(point2, scale2, originPoint) + translate;
}
function applyAxisDelta(axis, translate = 0, scale2 = 1, originPoint, boxScale) {
  axis.min = applyPointDelta(axis.min, translate, scale2, originPoint, boxScale);
  axis.max = applyPointDelta(axis.max, translate, scale2, originPoint, boxScale);
}
function applyBoxDelta(box, { x, y }) {
  applyAxisDelta(box.x, x.translate, x.scale, x.originPoint);
  applyAxisDelta(box.y, y.translate, y.scale, y.originPoint);
}
var TREE_SCALE_SNAP_MIN = 0.999999999999;
var TREE_SCALE_SNAP_MAX = 1.0000000000001;
function applyTreeDeltas(box, treeScale, treePath, isSharedTransition = false) {
  const treeLength = treePath.length;
  if (!treeLength)
    return;
  treeScale.x = treeScale.y = 1;
  let node;
  let delta;
  for (let i = 0; i < treeLength; i++) {
    node = treePath[i];
    delta = node.projectionDelta;
    const { visualElement } = node.options;
    if (visualElement && visualElement.props.style && visualElement.props.style.display === "contents") {
      continue;
    }
    if (isSharedTransition && node.options.layoutScroll && node.scroll && node !== node.root) {
      transformBox(box, {
        x: -node.scroll.offset.x,
        y: -node.scroll.offset.y
      });
    }
    if (delta) {
      treeScale.x *= delta.x.scale;
      treeScale.y *= delta.y.scale;
      applyBoxDelta(box, delta);
    }
    if (isSharedTransition && hasTransform(node.latestValues)) {
      transformBox(box, node.latestValues);
    }
  }
  if (treeScale.x < TREE_SCALE_SNAP_MAX && treeScale.x > TREE_SCALE_SNAP_MIN) {
    treeScale.x = 1;
  }
  if (treeScale.y < TREE_SCALE_SNAP_MAX && treeScale.y > TREE_SCALE_SNAP_MIN) {
    treeScale.y = 1;
  }
}
function translateAxis(axis, distance2) {
  axis.min = axis.min + distance2;
  axis.max = axis.max + distance2;
}
function transformAxis(axis, axisTranslate, axisScale, boxScale, axisOrigin = 0.5) {
  const originPoint = mixNumber(axis.min, axis.max, axisOrigin);
  applyAxisDelta(axis, axisTranslate, axisScale, originPoint, boxScale);
}
function transformBox(box, transform2) {
  transformAxis(box.x, transform2.x, transform2.scaleX, transform2.scale, transform2.originX);
  transformAxis(box.y, transform2.y, transform2.scaleY, transform2.scale, transform2.originY);
}

// node_modules/framer-motion/dist/es/projection/utils/measure.mjs
function measureViewportBox(instance, transformPoint2) {
  return convertBoundingBoxToBox(transformBoxPoints(instance.getBoundingClientRect(), transformPoint2));
}
function measurePageBox(element, rootProjectionNode2, transformPagePoint) {
  const viewportBox = measureViewportBox(element, transformPagePoint);
  const { scroll: scroll2 } = rootProjectionNode2;
  if (scroll2) {
    translateAxis(viewportBox.x, scroll2.offset.x);
    translateAxis(viewportBox.y, scroll2.offset.y);
  }
  return viewportBox;
}

// node_modules/framer-motion/dist/es/utils/get-context-window.mjs
var getContextWindow = ({ current }) => {
  return current ? current.ownerDocument.defaultView : null;
};

// node_modules/framer-motion/dist/es/gestures/drag/VisualElementDragControls.mjs
var elementDragControls = /* @__PURE__ */ new WeakMap();
var VisualElementDragControls = class {
  constructor(visualElement) {
    this.openDragLock = null;
    this.isDragging = false;
    this.currentDirection = null;
    this.originPoint = { x: 0, y: 0 };
    this.constraints = false;
    this.hasMutatedConstraints = false;
    this.elastic = createBox();
    this.visualElement = visualElement;
  }
  start(originEvent, { snapToCursor = false } = {}) {
    const { presenceContext } = this.visualElement;
    if (presenceContext && presenceContext.isPresent === false)
      return;
    const onSessionStart = (event) => {
      const { dragSnapToOrigin: dragSnapToOrigin2 } = this.getProps();
      dragSnapToOrigin2 ? this.pauseAnimation() : this.stopAnimation();
      if (snapToCursor) {
        this.snapToCursor(extractEventInfo(event).point);
      }
    };
    const onStart = (event, info) => {
      const { drag: drag2, dragPropagation, onDragStart } = this.getProps();
      if (drag2 && !dragPropagation) {
        if (this.openDragLock)
          this.openDragLock();
        this.openDragLock = setDragLock(drag2);
        if (!this.openDragLock)
          return;
      }
      this.isDragging = true;
      this.currentDirection = null;
      this.resolveConstraints();
      if (this.visualElement.projection) {
        this.visualElement.projection.isAnimationBlocked = true;
        this.visualElement.projection.target = void 0;
      }
      eachAxis((axis) => {
        let current = this.getAxisMotionValue(axis).get() || 0;
        if (percent.test(current)) {
          const { projection } = this.visualElement;
          if (projection && projection.layout) {
            const measuredAxis = projection.layout.layoutBox[axis];
            if (measuredAxis) {
              const length = calcLength(measuredAxis);
              current = length * (parseFloat(current) / 100);
            }
          }
        }
        this.originPoint[axis] = current;
      });
      if (onDragStart) {
        frame.postRender(() => onDragStart(event, info));
      }
      addValueToWillChange(this.visualElement, "transform");
      const { animationState } = this.visualElement;
      animationState && animationState.setActive("whileDrag", true);
    };
    const onMove = (event, info) => {
      const { dragPropagation, dragDirectionLock, onDirectionLock, onDrag } = this.getProps();
      if (!dragPropagation && !this.openDragLock)
        return;
      const { offset } = info;
      if (dragDirectionLock && this.currentDirection === null) {
        this.currentDirection = getCurrentDirection(offset);
        if (this.currentDirection !== null) {
          onDirectionLock && onDirectionLock(this.currentDirection);
        }
        return;
      }
      this.updateAxis("x", info.point, offset);
      this.updateAxis("y", info.point, offset);
      this.visualElement.render();
      onDrag && onDrag(event, info);
    };
    const onSessionEnd = (event, info) => this.stop(event, info);
    const resumeAnimation = () => eachAxis((axis) => {
      var _a;
      return this.getAnimationState(axis) === "paused" && ((_a = this.getAxisMotionValue(axis).animation) === null || _a === void 0 ? void 0 : _a.play());
    });
    const { dragSnapToOrigin } = this.getProps();
    this.panSession = new PanSession(originEvent, {
      onSessionStart,
      onStart,
      onMove,
      onSessionEnd,
      resumeAnimation
    }, {
      transformPagePoint: this.visualElement.getTransformPagePoint(),
      dragSnapToOrigin,
      contextWindow: getContextWindow(this.visualElement)
    });
  }
  stop(event, info) {
    const isDragging2 = this.isDragging;
    this.cancel();
    if (!isDragging2)
      return;
    const { velocity } = info;
    this.startAnimation(velocity);
    const { onDragEnd } = this.getProps();
    if (onDragEnd) {
      frame.postRender(() => onDragEnd(event, info));
    }
  }
  cancel() {
    this.isDragging = false;
    const { projection, animationState } = this.visualElement;
    if (projection) {
      projection.isAnimationBlocked = false;
    }
    this.panSession && this.panSession.end();
    this.panSession = void 0;
    const { dragPropagation } = this.getProps();
    if (!dragPropagation && this.openDragLock) {
      this.openDragLock();
      this.openDragLock = null;
    }
    animationState && animationState.setActive("whileDrag", false);
  }
  updateAxis(axis, _point, offset) {
    const { drag: drag2 } = this.getProps();
    if (!offset || !shouldDrag(axis, drag2, this.currentDirection))
      return;
    const axisValue = this.getAxisMotionValue(axis);
    let next = this.originPoint[axis] + offset[axis];
    if (this.constraints && this.constraints[axis]) {
      next = applyConstraints(next, this.constraints[axis], this.elastic[axis]);
    }
    axisValue.set(next);
  }
  resolveConstraints() {
    var _a;
    const { dragConstraints, dragElastic } = this.getProps();
    const layout2 = this.visualElement.projection && !this.visualElement.projection.layout ? this.visualElement.projection.measure(false) : (_a = this.visualElement.projection) === null || _a === void 0 ? void 0 : _a.layout;
    const prevConstraints = this.constraints;
    if (dragConstraints && isRefObject(dragConstraints)) {
      if (!this.constraints) {
        this.constraints = this.resolveRefConstraints();
      }
    } else {
      if (dragConstraints && layout2) {
        this.constraints = calcRelativeConstraints(layout2.layoutBox, dragConstraints);
      } else {
        this.constraints = false;
      }
    }
    this.elastic = resolveDragElastic(dragElastic);
    if (prevConstraints !== this.constraints && layout2 && this.constraints && !this.hasMutatedConstraints) {
      eachAxis((axis) => {
        if (this.constraints !== false && this.getAxisMotionValue(axis)) {
          this.constraints[axis] = rebaseAxisConstraints(layout2.layoutBox[axis], this.constraints[axis]);
        }
      });
    }
  }
  resolveRefConstraints() {
    const { dragConstraints: constraints, onMeasureDragConstraints } = this.getProps();
    if (!constraints || !isRefObject(constraints))
      return false;
    const constraintsElement = constraints.current;
    invariant(constraintsElement !== null, "If `dragConstraints` is set as a React ref, that ref must be passed to another component's `ref` prop.");
    const { projection } = this.visualElement;
    if (!projection || !projection.layout)
      return false;
    const constraintsBox = measurePageBox(constraintsElement, projection.root, this.visualElement.getTransformPagePoint());
    let measuredConstraints = calcViewportConstraints(projection.layout.layoutBox, constraintsBox);
    if (onMeasureDragConstraints) {
      const userConstraints = onMeasureDragConstraints(convertBoxToBoundingBox(measuredConstraints));
      this.hasMutatedConstraints = !!userConstraints;
      if (userConstraints) {
        measuredConstraints = convertBoundingBoxToBox(userConstraints);
      }
    }
    return measuredConstraints;
  }
  startAnimation(velocity) {
    const { drag: drag2, dragMomentum, dragElastic, dragTransition, dragSnapToOrigin, onDragTransitionEnd } = this.getProps();
    const constraints = this.constraints || {};
    const momentumAnimations = eachAxis((axis) => {
      if (!shouldDrag(axis, drag2, this.currentDirection)) {
        return;
      }
      let transition = constraints && constraints[axis] || {};
      if (dragSnapToOrigin)
        transition = { min: 0, max: 0 };
      const bounceStiffness = dragElastic ? 200 : 1e6;
      const bounceDamping = dragElastic ? 40 : 1e7;
      const inertia2 = {
        type: "inertia",
        velocity: dragMomentum ? velocity[axis] : 0,
        bounceStiffness,
        bounceDamping,
        timeConstant: 750,
        restDelta: 1,
        restSpeed: 10,
        ...dragTransition,
        ...transition
      };
      return this.startAxisValueAnimation(axis, inertia2);
    });
    return Promise.all(momentumAnimations).then(onDragTransitionEnd);
  }
  startAxisValueAnimation(axis, transition) {
    const axisValue = this.getAxisMotionValue(axis);
    addValueToWillChange(this.visualElement, axis);
    return axisValue.start(animateMotionValue(axis, axisValue, 0, transition, this.visualElement, false));
  }
  stopAnimation() {
    eachAxis((axis) => this.getAxisMotionValue(axis).stop());
  }
  pauseAnimation() {
    eachAxis((axis) => {
      var _a;
      return (_a = this.getAxisMotionValue(axis).animation) === null || _a === void 0 ? void 0 : _a.pause();
    });
  }
  getAnimationState(axis) {
    var _a;
    return (_a = this.getAxisMotionValue(axis).animation) === null || _a === void 0 ? void 0 : _a.state;
  }
  /**
   * Drag works differently depending on which props are provided.
   *
   * - If _dragX and _dragY are provided, we output the gesture delta directly to those motion values.
   * - Otherwise, we apply the delta to the x/y motion values.
   */
  getAxisMotionValue(axis) {
    const dragKey = `_drag${axis.toUpperCase()}`;
    const props = this.visualElement.getProps();
    const externalMotionValue = props[dragKey];
    return externalMotionValue ? externalMotionValue : this.visualElement.getValue(axis, (props.initial ? props.initial[axis] : void 0) || 0);
  }
  snapToCursor(point2) {
    eachAxis((axis) => {
      const { drag: drag2 } = this.getProps();
      if (!shouldDrag(axis, drag2, this.currentDirection))
        return;
      const { projection } = this.visualElement;
      const axisValue = this.getAxisMotionValue(axis);
      if (projection && projection.layout) {
        const { min, max } = projection.layout.layoutBox[axis];
        axisValue.set(point2[axis] - mixNumber(min, max, 0.5));
      }
    });
  }
  /**
   * When the viewport resizes we want to check if the measured constraints
   * have changed and, if so, reposition the element within those new constraints
   * relative to where it was before the resize.
   */
  scalePositionWithinConstraints() {
    if (!this.visualElement.current)
      return;
    const { drag: drag2, dragConstraints } = this.getProps();
    const { projection } = this.visualElement;
    if (!isRefObject(dragConstraints) || !projection || !this.constraints)
      return;
    this.stopAnimation();
    const boxProgress = { x: 0, y: 0 };
    eachAxis((axis) => {
      const axisValue = this.getAxisMotionValue(axis);
      if (axisValue && this.constraints !== false) {
        const latest = axisValue.get();
        boxProgress[axis] = calcOrigin2({ min: latest, max: latest }, this.constraints[axis]);
      }
    });
    const { transformTemplate } = this.visualElement.getProps();
    this.visualElement.current.style.transform = transformTemplate ? transformTemplate({}, "") : "none";
    projection.root && projection.root.updateScroll();
    projection.updateLayout();
    this.resolveConstraints();
    eachAxis((axis) => {
      if (!shouldDrag(axis, drag2, null))
        return;
      const axisValue = this.getAxisMotionValue(axis);
      const { min, max } = this.constraints[axis];
      axisValue.set(mixNumber(min, max, boxProgress[axis]));
    });
  }
  addListeners() {
    if (!this.visualElement.current)
      return;
    elementDragControls.set(this.visualElement, this);
    const element = this.visualElement.current;
    const stopPointerListener = addPointerEvent(element, "pointerdown", (event) => {
      const { drag: drag2, dragListener = true } = this.getProps();
      drag2 && dragListener && this.start(event);
    });
    const measureDragConstraints = () => {
      const { dragConstraints } = this.getProps();
      if (isRefObject(dragConstraints) && dragConstraints.current) {
        this.constraints = this.resolveRefConstraints();
      }
    };
    const { projection } = this.visualElement;
    const stopMeasureLayoutListener = projection.addEventListener("measure", measureDragConstraints);
    if (projection && !projection.layout) {
      projection.root && projection.root.updateScroll();
      projection.updateLayout();
    }
    frame.read(measureDragConstraints);
    const stopResizeListener = addDomEvent(window, "resize", () => this.scalePositionWithinConstraints());
    const stopLayoutUpdateListener = projection.addEventListener("didUpdate", (({ delta, hasLayoutChanged }) => {
      if (this.isDragging && hasLayoutChanged) {
        eachAxis((axis) => {
          const motionValue2 = this.getAxisMotionValue(axis);
          if (!motionValue2)
            return;
          this.originPoint[axis] += delta[axis].translate;
          motionValue2.set(motionValue2.get() + delta[axis].translate);
        });
        this.visualElement.render();
      }
    }));
    return () => {
      stopResizeListener();
      stopPointerListener();
      stopMeasureLayoutListener();
      stopLayoutUpdateListener && stopLayoutUpdateListener();
    };
  }
  getProps() {
    const props = this.visualElement.getProps();
    const { drag: drag2 = false, dragDirectionLock = false, dragPropagation = false, dragConstraints = false, dragElastic = defaultElastic, dragMomentum = true } = props;
    return {
      ...props,
      drag: drag2,
      dragDirectionLock,
      dragPropagation,
      dragConstraints,
      dragElastic,
      dragMomentum
    };
  }
};
function shouldDrag(direction, drag2, currentDirection) {
  return (drag2 === true || drag2 === direction) && (currentDirection === null || currentDirection === direction);
}
function getCurrentDirection(offset, lockThreshold = 10) {
  let direction = null;
  if (Math.abs(offset.y) > lockThreshold) {
    direction = "y";
  } else if (Math.abs(offset.x) > lockThreshold) {
    direction = "x";
  }
  return direction;
}

// node_modules/framer-motion/dist/es/gestures/drag/index.mjs
var DragGesture = class extends Feature {
  constructor(node) {
    super(node);
    this.removeGroupControls = noop;
    this.removeListeners = noop;
    this.controls = new VisualElementDragControls(node);
  }
  mount() {
    const { dragControls } = this.node.getProps();
    if (dragControls) {
      this.removeGroupControls = dragControls.subscribe(this.controls);
    }
    this.removeListeners = this.controls.addListeners() || noop;
  }
  unmount() {
    this.removeGroupControls();
    this.removeListeners();
  }
};

// node_modules/framer-motion/dist/es/gestures/pan/index.mjs
var asyncHandler = (handler) => (event, info) => {
  if (handler) {
    frame.postRender(() => handler(event, info));
  }
};
var PanGesture = class extends Feature {
  constructor() {
    super(...arguments);
    this.removePointerDownListener = noop;
  }
  onPointerDown(pointerDownEvent) {
    this.session = new PanSession(pointerDownEvent, this.createPanHandlers(), {
      transformPagePoint: this.node.getTransformPagePoint(),
      contextWindow: getContextWindow(this.node)
    });
  }
  createPanHandlers() {
    const { onPanSessionStart, onPanStart, onPan, onPanEnd } = this.node.getProps();
    return {
      onSessionStart: asyncHandler(onPanSessionStart),
      onStart: asyncHandler(onPanStart),
      onMove: onPan,
      onEnd: (event, info) => {
        delete this.session;
        if (onPanEnd) {
          frame.postRender(() => onPanEnd(event, info));
        }
      }
    };
  }
  mount() {
    this.removePointerDownListener = addPointerEvent(this.node.current, "pointerdown", (event) => this.onPointerDown(event));
  }
  update() {
    this.session && this.session.updateHandlers(this.createPanHandlers());
  }
  unmount() {
    this.removePointerDownListener();
    this.session && this.session.end();
  }
};

// node_modules/framer-motion/dist/es/motion/features/layout/MeasureLayout.mjs
var import_jsx_runtime8 = require("react/jsx-runtime");
var import_react28 = require("react");

// node_modules/framer-motion/dist/es/projection/node/state.mjs
var globalProjectionState = {
  /**
   * Global flag as to whether the tree has animated since the last time
   * we resized the window
   */
  hasAnimatedSinceResize: true,
  /**
   * We set this to true once, on the first update. Any nodes added to the tree beyond that
   * update will be given a `data-projection-id` attribute.
   */
  hasEverUpdated: false
};

// node_modules/framer-motion/dist/es/projection/styles/scale-border-radius.mjs
function pixelsToPercent(pixels, axis) {
  if (axis.max === axis.min)
    return 0;
  return pixels / (axis.max - axis.min) * 100;
}
var correctBorderRadius = {
  correct: (latest, node) => {
    if (!node.target)
      return latest;
    if (typeof latest === "string") {
      if (px.test(latest)) {
        latest = parseFloat(latest);
      } else {
        return latest;
      }
    }
    const x = pixelsToPercent(latest, node.target.x);
    const y = pixelsToPercent(latest, node.target.y);
    return `${x}% ${y}%`;
  }
};

// node_modules/framer-motion/dist/es/projection/styles/scale-box-shadow.mjs
var correctBoxShadow = {
  correct: (latest, { treeScale, projectionDelta }) => {
    const original = latest;
    const shadow = complex.parse(latest);
    if (shadow.length > 5)
      return original;
    const template = complex.createTransformer(latest);
    const offset = typeof shadow[0] !== "number" ? 1 : 0;
    const xScale = projectionDelta.x.scale * treeScale.x;
    const yScale = projectionDelta.y.scale * treeScale.y;
    shadow[0 + offset] /= xScale;
    shadow[1 + offset] /= yScale;
    const averageScale = mixNumber(xScale, yScale, 0.5);
    if (typeof shadow[2 + offset] === "number")
      shadow[2 + offset] /= averageScale;
    if (typeof shadow[3 + offset] === "number")
      shadow[3 + offset] /= averageScale;
    return template(shadow);
  }
};

// node_modules/framer-motion/dist/es/motion/features/layout/MeasureLayout.mjs
var MeasureLayoutWithContext = class extends import_react28.Component {
  /**
   * This only mounts projection nodes for components that
   * need measuring, we might want to do it for all components
   * in order to incorporate transforms
   */
  componentDidMount() {
    const { visualElement, layoutGroup, switchLayoutGroup, layoutId } = this.props;
    const { projection } = visualElement;
    addScaleCorrector(defaultScaleCorrectors);
    if (projection) {
      if (layoutGroup.group)
        layoutGroup.group.add(projection);
      if (switchLayoutGroup && switchLayoutGroup.register && layoutId) {
        switchLayoutGroup.register(projection);
      }
      projection.root.didUpdate();
      projection.addEventListener("animationComplete", () => {
        this.safeToRemove();
      });
      projection.setOptions({
        ...projection.options,
        onExitComplete: () => this.safeToRemove()
      });
    }
    globalProjectionState.hasEverUpdated = true;
  }
  getSnapshotBeforeUpdate(prevProps) {
    const { layoutDependency, visualElement, drag: drag2, isPresent: isPresent2 } = this.props;
    const projection = visualElement.projection;
    if (!projection)
      return null;
    projection.isPresent = isPresent2;
    if (drag2 || prevProps.layoutDependency !== layoutDependency || layoutDependency === void 0) {
      projection.willUpdate();
    } else {
      this.safeToRemove();
    }
    if (prevProps.isPresent !== isPresent2) {
      if (isPresent2) {
        projection.promote();
      } else if (!projection.relegate()) {
        frame.postRender(() => {
          const stack = projection.getStack();
          if (!stack || !stack.members.length) {
            this.safeToRemove();
          }
        });
      }
    }
    return null;
  }
  componentDidUpdate() {
    const { projection } = this.props.visualElement;
    if (projection) {
      projection.root.didUpdate();
      microtask.postRender(() => {
        if (!projection.currentAnimation && projection.isLead()) {
          this.safeToRemove();
        }
      });
    }
  }
  componentWillUnmount() {
    const { visualElement, layoutGroup, switchLayoutGroup: promoteContext } = this.props;
    const { projection } = visualElement;
    if (projection) {
      projection.scheduleCheckAfterUnmount();
      if (layoutGroup && layoutGroup.group)
        layoutGroup.group.remove(projection);
      if (promoteContext && promoteContext.deregister)
        promoteContext.deregister(projection);
    }
  }
  safeToRemove() {
    const { safeToRemove } = this.props;
    safeToRemove && safeToRemove();
  }
  render() {
    return null;
  }
};
function MeasureLayout(props) {
  const [isPresent2, safeToRemove] = usePresence();
  const layoutGroup = (0, import_react28.useContext)(LayoutGroupContext);
  return (0, import_jsx_runtime8.jsx)(MeasureLayoutWithContext, { ...props, layoutGroup, switchLayoutGroup: (0, import_react28.useContext)(SwitchLayoutGroupContext), isPresent: isPresent2, safeToRemove });
}
var defaultScaleCorrectors = {
  borderRadius: {
    ...correctBorderRadius,
    applyTo: [
      "borderTopLeftRadius",
      "borderTopRightRadius",
      "borderBottomLeftRadius",
      "borderBottomRightRadius"
    ]
  },
  borderTopLeftRadius: correctBorderRadius,
  borderTopRightRadius: correctBorderRadius,
  borderBottomLeftRadius: correctBorderRadius,
  borderBottomRightRadius: correctBorderRadius,
  boxShadow: correctBoxShadow
};

// node_modules/framer-motion/dist/es/animation/animate/single-value.mjs
function animateSingleValue(value, keyframes2, options) {
  const motionValue$1 = isMotionValue(value) ? value : motionValue(value);
  motionValue$1.start(animateMotionValue("", motionValue$1, keyframes2, options));
  return motionValue$1.animation;
}

// node_modules/framer-motion/dist/es/render/dom/utils/is-svg-element.mjs
function isSVGElement(element) {
  return element instanceof SVGElement && element.tagName !== "svg";
}

// node_modules/framer-motion/dist/es/render/utils/compare-by-depth.mjs
var compareByDepth = (a, b) => a.depth - b.depth;

// node_modules/framer-motion/dist/es/render/utils/flat-tree.mjs
var FlatTree = class {
  constructor() {
    this.children = [];
    this.isDirty = false;
  }
  add(child) {
    addUniqueItem(this.children, child);
    this.isDirty = true;
  }
  remove(child) {
    removeItem(this.children, child);
    this.isDirty = true;
  }
  forEach(callback) {
    this.isDirty && this.children.sort(compareByDepth);
    this.isDirty = false;
    this.children.forEach(callback);
  }
};

// node_modules/framer-motion/dist/es/utils/delay.mjs
function delay(callback, timeout) {
  const start = time.now();
  const checkElapsed = ({ timestamp }) => {
    const elapsed = timestamp - start;
    if (elapsed >= timeout) {
      cancelFrame(checkElapsed);
      callback(elapsed - timeout);
    }
  };
  frame.read(checkElapsed, true);
  return () => cancelFrame(checkElapsed);
}

// node_modules/framer-motion/dist/es/projection/animation/mix-values.mjs
var borders = ["TopLeft", "TopRight", "BottomLeft", "BottomRight"];
var numBorders = borders.length;
var asNumber = (value) => typeof value === "string" ? parseFloat(value) : value;
var isPx = (value) => typeof value === "number" || px.test(value);
function mixValues(target, follow, lead, progress2, shouldCrossfadeOpacity, isOnlyMember) {
  if (shouldCrossfadeOpacity) {
    target.opacity = mixNumber(
      0,
      // TODO Reinstate this if only child
      lead.opacity !== void 0 ? lead.opacity : 1,
      easeCrossfadeIn(progress2)
    );
    target.opacityExit = mixNumber(follow.opacity !== void 0 ? follow.opacity : 1, 0, easeCrossfadeOut(progress2));
  } else if (isOnlyMember) {
    target.opacity = mixNumber(follow.opacity !== void 0 ? follow.opacity : 1, lead.opacity !== void 0 ? lead.opacity : 1, progress2);
  }
  for (let i = 0; i < numBorders; i++) {
    const borderLabel = `border${borders[i]}Radius`;
    let followRadius = getRadius(follow, borderLabel);
    let leadRadius = getRadius(lead, borderLabel);
    if (followRadius === void 0 && leadRadius === void 0)
      continue;
    followRadius || (followRadius = 0);
    leadRadius || (leadRadius = 0);
    const canMix = followRadius === 0 || leadRadius === 0 || isPx(followRadius) === isPx(leadRadius);
    if (canMix) {
      target[borderLabel] = Math.max(mixNumber(asNumber(followRadius), asNumber(leadRadius), progress2), 0);
      if (percent.test(leadRadius) || percent.test(followRadius)) {
        target[borderLabel] += "%";
      }
    } else {
      target[borderLabel] = leadRadius;
    }
  }
  if (follow.rotate || lead.rotate) {
    target.rotate = mixNumber(follow.rotate || 0, lead.rotate || 0, progress2);
  }
}
function getRadius(values, radiusName) {
  return values[radiusName] !== void 0 ? values[radiusName] : values.borderRadius;
}
var easeCrossfadeIn = /* @__PURE__ */ compress(0, 0.5, circOut);
var easeCrossfadeOut = /* @__PURE__ */ compress(0.5, 0.95, noop);
function compress(min, max, easing) {
  return (p) => {
    if (p < min)
      return 0;
    if (p > max)
      return 1;
    return easing(progress(min, max, p));
  };
}

// node_modules/framer-motion/dist/es/projection/geometry/copy.mjs
function copyAxisInto(axis, originAxis) {
  axis.min = originAxis.min;
  axis.max = originAxis.max;
}
function copyBoxInto(box, originBox) {
  copyAxisInto(box.x, originBox.x);
  copyAxisInto(box.y, originBox.y);
}
function copyAxisDeltaInto(delta, originDelta) {
  delta.translate = originDelta.translate;
  delta.scale = originDelta.scale;
  delta.originPoint = originDelta.originPoint;
  delta.origin = originDelta.origin;
}

// node_modules/framer-motion/dist/es/projection/geometry/delta-remove.mjs
function removePointDelta(point2, translate, scale2, originPoint, boxScale) {
  point2 -= translate;
  point2 = scalePoint(point2, 1 / scale2, originPoint);
  if (boxScale !== void 0) {
    point2 = scalePoint(point2, 1 / boxScale, originPoint);
  }
  return point2;
}
function removeAxisDelta(axis, translate = 0, scale2 = 1, origin = 0.5, boxScale, originAxis = axis, sourceAxis = axis) {
  if (percent.test(translate)) {
    translate = parseFloat(translate);
    const relativeProgress = mixNumber(sourceAxis.min, sourceAxis.max, translate / 100);
    translate = relativeProgress - sourceAxis.min;
  }
  if (typeof translate !== "number")
    return;
  let originPoint = mixNumber(originAxis.min, originAxis.max, origin);
  if (axis === originAxis)
    originPoint -= translate;
  axis.min = removePointDelta(axis.min, translate, scale2, originPoint, boxScale);
  axis.max = removePointDelta(axis.max, translate, scale2, originPoint, boxScale);
}
function removeAxisTransforms(axis, transforms, [key, scaleKey, originKey], origin, sourceAxis) {
  removeAxisDelta(axis, transforms[key], transforms[scaleKey], transforms[originKey], transforms.scale, origin, sourceAxis);
}
var xKeys = ["x", "scaleX", "originX"];
var yKeys = ["y", "scaleY", "originY"];
function removeBoxTransforms(box, transforms, originBox, sourceBox) {
  removeAxisTransforms(box.x, transforms, xKeys, originBox ? originBox.x : void 0, sourceBox ? sourceBox.x : void 0);
  removeAxisTransforms(box.y, transforms, yKeys, originBox ? originBox.y : void 0, sourceBox ? sourceBox.y : void 0);
}

// node_modules/framer-motion/dist/es/projection/geometry/utils.mjs
function isAxisDeltaZero(delta) {
  return delta.translate === 0 && delta.scale === 1;
}
function isDeltaZero(delta) {
  return isAxisDeltaZero(delta.x) && isAxisDeltaZero(delta.y);
}
function axisEquals(a, b) {
  return a.min === b.min && a.max === b.max;
}
function boxEquals(a, b) {
  return axisEquals(a.x, b.x) && axisEquals(a.y, b.y);
}
function axisEqualsRounded(a, b) {
  return Math.round(a.min) === Math.round(b.min) && Math.round(a.max) === Math.round(b.max);
}
function boxEqualsRounded(a, b) {
  return axisEqualsRounded(a.x, b.x) && axisEqualsRounded(a.y, b.y);
}
function aspectRatio(box) {
  return calcLength(box.x) / calcLength(box.y);
}
function axisDeltaEquals(a, b) {
  return a.translate === b.translate && a.scale === b.scale && a.originPoint === b.originPoint;
}

// node_modules/framer-motion/dist/es/projection/shared/stack.mjs
var NodeStack = class {
  constructor() {
    this.members = [];
  }
  add(node) {
    addUniqueItem(this.members, node);
    node.scheduleRender();
  }
  remove(node) {
    removeItem(this.members, node);
    if (node === this.prevLead) {
      this.prevLead = void 0;
    }
    if (node === this.lead) {
      const prevLead = this.members[this.members.length - 1];
      if (prevLead) {
        this.promote(prevLead);
      }
    }
  }
  relegate(node) {
    const indexOfNode = this.members.findIndex((member) => node === member);
    if (indexOfNode === 0)
      return false;
    let prevLead;
    for (let i = indexOfNode; i >= 0; i--) {
      const member = this.members[i];
      if (member.isPresent !== false) {
        prevLead = member;
        break;
      }
    }
    if (prevLead) {
      this.promote(prevLead);
      return true;
    } else {
      return false;
    }
  }
  promote(node, preserveFollowOpacity) {
    const prevLead = this.lead;
    if (node === prevLead)
      return;
    this.prevLead = prevLead;
    this.lead = node;
    node.show();
    if (prevLead) {
      prevLead.instance && prevLead.scheduleRender();
      node.scheduleRender();
      node.resumeFrom = prevLead;
      if (preserveFollowOpacity) {
        node.resumeFrom.preserveOpacity = true;
      }
      if (prevLead.snapshot) {
        node.snapshot = prevLead.snapshot;
        node.snapshot.latestValues = prevLead.animationValues || prevLead.latestValues;
      }
      if (node.root && node.root.isUpdating) {
        node.isLayoutDirty = true;
      }
      const { crossfade } = node.options;
      if (crossfade === false) {
        prevLead.hide();
      }
    }
  }
  exitAnimationComplete() {
    this.members.forEach((node) => {
      const { options, resumingFrom } = node;
      options.onExitComplete && options.onExitComplete();
      if (resumingFrom) {
        resumingFrom.options.onExitComplete && resumingFrom.options.onExitComplete();
      }
    });
  }
  scheduleRender() {
    this.members.forEach((node) => {
      node.instance && node.scheduleRender(false);
    });
  }
  /**
   * Clear any leads that have been removed this render to prevent them from being
   * used in future animations and to prevent memory leaks
   */
  removeLeadSnapshot() {
    if (this.lead && this.lead.snapshot) {
      this.lead.snapshot = void 0;
    }
  }
};

// node_modules/framer-motion/dist/es/projection/styles/transform.mjs
function buildProjectionTransform(delta, treeScale, latestTransform) {
  let transform2 = "";
  const xTranslate = delta.x.translate / treeScale.x;
  const yTranslate = delta.y.translate / treeScale.y;
  const zTranslate = (latestTransform === null || latestTransform === void 0 ? void 0 : latestTransform.z) || 0;
  if (xTranslate || yTranslate || zTranslate) {
    transform2 = `translate3d(${xTranslate}px, ${yTranslate}px, ${zTranslate}px) `;
  }
  if (treeScale.x !== 1 || treeScale.y !== 1) {
    transform2 += `scale(${1 / treeScale.x}, ${1 / treeScale.y}) `;
  }
  if (latestTransform) {
    const { transformPerspective, rotate, rotateX, rotateY, skewX, skewY } = latestTransform;
    if (transformPerspective)
      transform2 = `perspective(${transformPerspective}px) ${transform2}`;
    if (rotate)
      transform2 += `rotate(${rotate}deg) `;
    if (rotateX)
      transform2 += `rotateX(${rotateX}deg) `;
    if (rotateY)
      transform2 += `rotateY(${rotateY}deg) `;
    if (skewX)
      transform2 += `skewX(${skewX}deg) `;
    if (skewY)
      transform2 += `skewY(${skewY}deg) `;
  }
  const elementScaleX = delta.x.scale * treeScale.x;
  const elementScaleY = delta.y.scale * treeScale.y;
  if (elementScaleX !== 1 || elementScaleY !== 1) {
    transform2 += `scale(${elementScaleX}, ${elementScaleY})`;
  }
  return transform2 || "none";
}

// node_modules/framer-motion/dist/es/projection/node/create-projection-node.mjs
var metrics = {
  type: "projectionFrame",
  totalNodes: 0,
  resolvedTargetDeltas: 0,
  recalculatedProjection: 0
};
var isDebug = typeof window !== "undefined" && window.MotionDebug !== void 0;
var transformAxes = ["", "X", "Y", "Z"];
var hiddenVisibility = { visibility: "hidden" };
var animationTarget = 1e3;
var id2 = 0;
function resetDistortingTransform(key, visualElement, values, sharedAnimationValues) {
  const { latestValues } = visualElement;
  if (latestValues[key]) {
    values[key] = latestValues[key];
    visualElement.setStaticValue(key, 0);
    if (sharedAnimationValues) {
      sharedAnimationValues[key] = 0;
    }
  }
}
function cancelTreeOptimisedTransformAnimations(projectionNode) {
  projectionNode.hasCheckedOptimisedAppear = true;
  if (projectionNode.root === projectionNode)
    return;
  const { visualElement } = projectionNode.options;
  if (!visualElement)
    return;
  const appearId = getOptimisedAppearId(visualElement);
  if (window.MotionHasOptimisedAnimation(appearId, "transform")) {
    const { layout: layout2, layoutId } = projectionNode.options;
    window.MotionCancelOptimisedAnimation(appearId, "transform", frame, !(layout2 || layoutId));
  }
  const { parent } = projectionNode;
  if (parent && !parent.hasCheckedOptimisedAppear) {
    cancelTreeOptimisedTransformAnimations(parent);
  }
}
function createProjectionNode2({ attachResizeListener, defaultParent, measureScroll, checkIsScrollRoot, resetTransform }) {
  return class ProjectionNode {
    constructor(latestValues = {}, parent = defaultParent === null || defaultParent === void 0 ? void 0 : defaultParent()) {
      this.id = id2++;
      this.animationId = 0;
      this.children = /* @__PURE__ */ new Set();
      this.options = {};
      this.isTreeAnimating = false;
      this.isAnimationBlocked = false;
      this.isLayoutDirty = false;
      this.isProjectionDirty = false;
      this.isSharedProjectionDirty = false;
      this.isTransformDirty = false;
      this.updateManuallyBlocked = false;
      this.updateBlockedByResize = false;
      this.isUpdating = false;
      this.isSVG = false;
      this.needsReset = false;
      this.shouldResetTransform = false;
      this.hasCheckedOptimisedAppear = false;
      this.treeScale = { x: 1, y: 1 };
      this.eventHandlers = /* @__PURE__ */ new Map();
      this.hasTreeAnimated = false;
      this.updateScheduled = false;
      this.scheduleUpdate = () => this.update();
      this.projectionUpdateScheduled = false;
      this.checkUpdateFailed = () => {
        if (this.isUpdating) {
          this.isUpdating = false;
          this.clearAllSnapshots();
        }
      };
      this.updateProjection = () => {
        this.projectionUpdateScheduled = false;
        if (isDebug) {
          metrics.totalNodes = metrics.resolvedTargetDeltas = metrics.recalculatedProjection = 0;
        }
        this.nodes.forEach(propagateDirtyNodes);
        this.nodes.forEach(resolveTargetDelta);
        this.nodes.forEach(calcProjection);
        this.nodes.forEach(cleanDirtyNodes);
        if (isDebug) {
          window.MotionDebug.record(metrics);
        }
      };
      this.resolvedRelativeTargetAt = 0;
      this.hasProjected = false;
      this.isVisible = true;
      this.animationProgress = 0;
      this.sharedNodes = /* @__PURE__ */ new Map();
      this.latestValues = latestValues;
      this.root = parent ? parent.root || parent : this;
      this.path = parent ? [...parent.path, parent] : [];
      this.parent = parent;
      this.depth = parent ? parent.depth + 1 : 0;
      for (let i = 0; i < this.path.length; i++) {
        this.path[i].shouldResetTransform = true;
      }
      if (this.root === this)
        this.nodes = new FlatTree();
    }
    addEventListener(name, handler) {
      if (!this.eventHandlers.has(name)) {
        this.eventHandlers.set(name, new SubscriptionManager());
      }
      return this.eventHandlers.get(name).add(handler);
    }
    notifyListeners(name, ...args) {
      const subscriptionManager = this.eventHandlers.get(name);
      subscriptionManager && subscriptionManager.notify(...args);
    }
    hasListeners(name) {
      return this.eventHandlers.has(name);
    }
    /**
     * Lifecycles
     */
    mount(instance, isLayoutDirty = this.root.hasTreeAnimated) {
      if (this.instance)
        return;
      this.isSVG = isSVGElement(instance);
      this.instance = instance;
      const { layoutId, layout: layout2, visualElement } = this.options;
      if (visualElement && !visualElement.current) {
        visualElement.mount(instance);
      }
      this.root.nodes.add(this);
      this.parent && this.parent.children.add(this);
      if (isLayoutDirty && (layout2 || layoutId)) {
        this.isLayoutDirty = true;
      }
      if (attachResizeListener) {
        let cancelDelay;
        const resizeUnblockUpdate = () => this.root.updateBlockedByResize = false;
        attachResizeListener(instance, () => {
          this.root.updateBlockedByResize = true;
          cancelDelay && cancelDelay();
          cancelDelay = delay(resizeUnblockUpdate, 250);
          if (globalProjectionState.hasAnimatedSinceResize) {
            globalProjectionState.hasAnimatedSinceResize = false;
            this.nodes.forEach(finishAnimation);
          }
        });
      }
      if (layoutId) {
        this.root.registerSharedNode(layoutId, this);
      }
      if (this.options.animate !== false && visualElement && (layoutId || layout2)) {
        this.addEventListener("didUpdate", ({ delta, hasLayoutChanged, hasRelativeTargetChanged, layout: newLayout }) => {
          if (this.isTreeAnimationBlocked()) {
            this.target = void 0;
            this.relativeTarget = void 0;
            return;
          }
          const layoutTransition = this.options.transition || visualElement.getDefaultTransition() || defaultLayoutTransition;
          const { onLayoutAnimationStart, onLayoutAnimationComplete } = visualElement.getProps();
          const targetChanged = !this.targetLayout || !boxEqualsRounded(this.targetLayout, newLayout) || hasRelativeTargetChanged;
          const hasOnlyRelativeTargetChanged = !hasLayoutChanged && hasRelativeTargetChanged;
          if (this.options.layoutRoot || this.resumeFrom && this.resumeFrom.instance || hasOnlyRelativeTargetChanged || hasLayoutChanged && (targetChanged || !this.currentAnimation)) {
            if (this.resumeFrom) {
              this.resumingFrom = this.resumeFrom;
              this.resumingFrom.resumingFrom = void 0;
            }
            this.setAnimationOrigin(delta, hasOnlyRelativeTargetChanged);
            const animationOptions = {
              ...getValueTransition(layoutTransition, "layout"),
              onPlay: onLayoutAnimationStart,
              onComplete: onLayoutAnimationComplete
            };
            if (visualElement.shouldReduceMotion || this.options.layoutRoot) {
              animationOptions.delay = 0;
              animationOptions.type = false;
            }
            this.startAnimation(animationOptions);
          } else {
            if (!hasLayoutChanged) {
              finishAnimation(this);
            }
            if (this.isLead() && this.options.onExitComplete) {
              this.options.onExitComplete();
            }
          }
          this.targetLayout = newLayout;
        });
      }
    }
    unmount() {
      this.options.layoutId && this.willUpdate();
      this.root.nodes.remove(this);
      const stack = this.getStack();
      stack && stack.remove(this);
      this.parent && this.parent.children.delete(this);
      this.instance = void 0;
      cancelFrame(this.updateProjection);
    }
    // only on the root
    blockUpdate() {
      this.updateManuallyBlocked = true;
    }
    unblockUpdate() {
      this.updateManuallyBlocked = false;
    }
    isUpdateBlocked() {
      return this.updateManuallyBlocked || this.updateBlockedByResize;
    }
    isTreeAnimationBlocked() {
      return this.isAnimationBlocked || this.parent && this.parent.isTreeAnimationBlocked() || false;
    }
    // Note: currently only running on root node
    startUpdate() {
      if (this.isUpdateBlocked())
        return;
      this.isUpdating = true;
      this.nodes && this.nodes.forEach(resetSkewAndRotation);
      this.animationId++;
    }
    getTransformTemplate() {
      const { visualElement } = this.options;
      return visualElement && visualElement.getProps().transformTemplate;
    }
    willUpdate(shouldNotifyListeners = true) {
      this.root.hasTreeAnimated = true;
      if (this.root.isUpdateBlocked()) {
        this.options.onExitComplete && this.options.onExitComplete();
        return;
      }
      if (window.MotionCancelOptimisedAnimation && !this.hasCheckedOptimisedAppear) {
        cancelTreeOptimisedTransformAnimations(this);
      }
      !this.root.isUpdating && this.root.startUpdate();
      if (this.isLayoutDirty)
        return;
      this.isLayoutDirty = true;
      for (let i = 0; i < this.path.length; i++) {
        const node = this.path[i];
        node.shouldResetTransform = true;
        node.updateScroll("snapshot");
        if (node.options.layoutRoot) {
          node.willUpdate(false);
        }
      }
      const { layoutId, layout: layout2 } = this.options;
      if (layoutId === void 0 && !layout2)
        return;
      const transformTemplate = this.getTransformTemplate();
      this.prevTransformTemplateValue = transformTemplate ? transformTemplate(this.latestValues, "") : void 0;
      this.updateSnapshot();
      shouldNotifyListeners && this.notifyListeners("willUpdate");
    }
    update() {
      this.updateScheduled = false;
      const updateWasBlocked = this.isUpdateBlocked();
      if (updateWasBlocked) {
        this.unblockUpdate();
        this.clearAllSnapshots();
        this.nodes.forEach(clearMeasurements);
        return;
      }
      if (!this.isUpdating) {
        this.nodes.forEach(clearIsLayoutDirty);
      }
      this.isUpdating = false;
      this.nodes.forEach(resetTransformStyle);
      this.nodes.forEach(updateLayout);
      this.nodes.forEach(notifyLayoutUpdate);
      this.clearAllSnapshots();
      const now2 = time.now();
      frameData.delta = clamp(0, 1e3 / 60, now2 - frameData.timestamp);
      frameData.timestamp = now2;
      frameData.isProcessing = true;
      frameSteps.update.process(frameData);
      frameSteps.preRender.process(frameData);
      frameSteps.render.process(frameData);
      frameData.isProcessing = false;
    }
    didUpdate() {
      if (!this.updateScheduled) {
        this.updateScheduled = true;
        microtask.read(this.scheduleUpdate);
      }
    }
    clearAllSnapshots() {
      this.nodes.forEach(clearSnapshot);
      this.sharedNodes.forEach(removeLeadSnapshots);
    }
    scheduleUpdateProjection() {
      if (!this.projectionUpdateScheduled) {
        this.projectionUpdateScheduled = true;
        frame.preRender(this.updateProjection, false, true);
      }
    }
    scheduleCheckAfterUnmount() {
      frame.postRender(() => {
        if (this.isLayoutDirty) {
          this.root.didUpdate();
        } else {
          this.root.checkUpdateFailed();
        }
      });
    }
    /**
     * Update measurements
     */
    updateSnapshot() {
      if (this.snapshot || !this.instance)
        return;
      this.snapshot = this.measure();
    }
    updateLayout() {
      if (!this.instance)
        return;
      this.updateScroll();
      if (!(this.options.alwaysMeasureLayout && this.isLead()) && !this.isLayoutDirty) {
        return;
      }
      if (this.resumeFrom && !this.resumeFrom.instance) {
        for (let i = 0; i < this.path.length; i++) {
          const node = this.path[i];
          node.updateScroll();
        }
      }
      const prevLayout = this.layout;
      this.layout = this.measure(false);
      this.layoutCorrected = createBox();
      this.isLayoutDirty = false;
      this.projectionDelta = void 0;
      this.notifyListeners("measure", this.layout.layoutBox);
      const { visualElement } = this.options;
      visualElement && visualElement.notify("LayoutMeasure", this.layout.layoutBox, prevLayout ? prevLayout.layoutBox : void 0);
    }
    updateScroll(phase = "measure") {
      let needsMeasurement = Boolean(this.options.layoutScroll && this.instance);
      if (this.scroll && this.scroll.animationId === this.root.animationId && this.scroll.phase === phase) {
        needsMeasurement = false;
      }
      if (needsMeasurement) {
        const isRoot = checkIsScrollRoot(this.instance);
        this.scroll = {
          animationId: this.root.animationId,
          phase,
          isRoot,
          offset: measureScroll(this.instance),
          wasRoot: this.scroll ? this.scroll.isRoot : isRoot
        };
      }
    }
    resetTransform() {
      if (!resetTransform)
        return;
      const isResetRequested = this.isLayoutDirty || this.shouldResetTransform || this.options.alwaysMeasureLayout;
      const hasProjection = this.projectionDelta && !isDeltaZero(this.projectionDelta);
      const transformTemplate = this.getTransformTemplate();
      const transformTemplateValue = transformTemplate ? transformTemplate(this.latestValues, "") : void 0;
      const transformTemplateHasChanged = transformTemplateValue !== this.prevTransformTemplateValue;
      if (isResetRequested && (hasProjection || hasTransform(this.latestValues) || transformTemplateHasChanged)) {
        resetTransform(this.instance, transformTemplateValue);
        this.shouldResetTransform = false;
        this.scheduleRender();
      }
    }
    measure(removeTransform = true) {
      const pageBox = this.measurePageBox();
      let layoutBox = this.removeElementScroll(pageBox);
      if (removeTransform) {
        layoutBox = this.removeTransform(layoutBox);
      }
      roundBox(layoutBox);
      return {
        animationId: this.root.animationId,
        measuredBox: pageBox,
        layoutBox,
        latestValues: {},
        source: this.id
      };
    }
    measurePageBox() {
      var _a;
      const { visualElement } = this.options;
      if (!visualElement)
        return createBox();
      const box = visualElement.measureViewportBox();
      const wasInScrollRoot = ((_a = this.scroll) === null || _a === void 0 ? void 0 : _a.wasRoot) || this.path.some(checkNodeWasScrollRoot);
      if (!wasInScrollRoot) {
        const { scroll: scroll2 } = this.root;
        if (scroll2) {
          translateAxis(box.x, scroll2.offset.x);
          translateAxis(box.y, scroll2.offset.y);
        }
      }
      return box;
    }
    removeElementScroll(box) {
      var _a;
      const boxWithoutScroll = createBox();
      copyBoxInto(boxWithoutScroll, box);
      if ((_a = this.scroll) === null || _a === void 0 ? void 0 : _a.wasRoot) {
        return boxWithoutScroll;
      }
      for (let i = 0; i < this.path.length; i++) {
        const node = this.path[i];
        const { scroll: scroll2, options } = node;
        if (node !== this.root && scroll2 && options.layoutScroll) {
          if (scroll2.wasRoot) {
            copyBoxInto(boxWithoutScroll, box);
          }
          translateAxis(boxWithoutScroll.x, scroll2.offset.x);
          translateAxis(boxWithoutScroll.y, scroll2.offset.y);
        }
      }
      return boxWithoutScroll;
    }
    applyTransform(box, transformOnly = false) {
      const withTransforms = createBox();
      copyBoxInto(withTransforms, box);
      for (let i = 0; i < this.path.length; i++) {
        const node = this.path[i];
        if (!transformOnly && node.options.layoutScroll && node.scroll && node !== node.root) {
          transformBox(withTransforms, {
            x: -node.scroll.offset.x,
            y: -node.scroll.offset.y
          });
        }
        if (!hasTransform(node.latestValues))
          continue;
        transformBox(withTransforms, node.latestValues);
      }
      if (hasTransform(this.latestValues)) {
        transformBox(withTransforms, this.latestValues);
      }
      return withTransforms;
    }
    removeTransform(box) {
      const boxWithoutTransform = createBox();
      copyBoxInto(boxWithoutTransform, box);
      for (let i = 0; i < this.path.length; i++) {
        const node = this.path[i];
        if (!node.instance)
          continue;
        if (!hasTransform(node.latestValues))
          continue;
        hasScale(node.latestValues) && node.updateSnapshot();
        const sourceBox = createBox();
        const nodeBox = node.measurePageBox();
        copyBoxInto(sourceBox, nodeBox);
        removeBoxTransforms(boxWithoutTransform, node.latestValues, node.snapshot ? node.snapshot.layoutBox : void 0, sourceBox);
      }
      if (hasTransform(this.latestValues)) {
        removeBoxTransforms(boxWithoutTransform, this.latestValues);
      }
      return boxWithoutTransform;
    }
    setTargetDelta(delta) {
      this.targetDelta = delta;
      this.root.scheduleUpdateProjection();
      this.isProjectionDirty = true;
    }
    setOptions(options) {
      this.options = {
        ...this.options,
        ...options,
        crossfade: options.crossfade !== void 0 ? options.crossfade : true
      };
    }
    clearMeasurements() {
      this.scroll = void 0;
      this.layout = void 0;
      this.snapshot = void 0;
      this.prevTransformTemplateValue = void 0;
      this.targetDelta = void 0;
      this.target = void 0;
      this.isLayoutDirty = false;
    }
    forceRelativeParentToResolveTarget() {
      if (!this.relativeParent)
        return;
      if (this.relativeParent.resolvedRelativeTargetAt !== frameData.timestamp) {
        this.relativeParent.resolveTargetDelta(true);
      }
    }
    resolveTargetDelta(forceRecalculation = false) {
      var _a;
      const lead = this.getLead();
      this.isProjectionDirty || (this.isProjectionDirty = lead.isProjectionDirty);
      this.isTransformDirty || (this.isTransformDirty = lead.isTransformDirty);
      this.isSharedProjectionDirty || (this.isSharedProjectionDirty = lead.isSharedProjectionDirty);
      const isShared = Boolean(this.resumingFrom) || this !== lead;
      const canSkip = !(forceRecalculation || isShared && this.isSharedProjectionDirty || this.isProjectionDirty || ((_a = this.parent) === null || _a === void 0 ? void 0 : _a.isProjectionDirty) || this.attemptToResolveRelativeTarget || this.root.updateBlockedByResize);
      if (canSkip)
        return;
      const { layout: layout2, layoutId } = this.options;
      if (!this.layout || !(layout2 || layoutId))
        return;
      this.resolvedRelativeTargetAt = frameData.timestamp;
      if (!this.targetDelta && !this.relativeTarget) {
        const relativeParent = this.getClosestProjectingParent();
        if (relativeParent && relativeParent.layout && this.animationProgress !== 1) {
          this.relativeParent = relativeParent;
          this.forceRelativeParentToResolveTarget();
          this.relativeTarget = createBox();
          this.relativeTargetOrigin = createBox();
          calcRelativePosition(this.relativeTargetOrigin, this.layout.layoutBox, relativeParent.layout.layoutBox);
          copyBoxInto(this.relativeTarget, this.relativeTargetOrigin);
        } else {
          this.relativeParent = this.relativeTarget = void 0;
        }
      }
      if (!this.relativeTarget && !this.targetDelta)
        return;
      if (!this.target) {
        this.target = createBox();
        this.targetWithTransforms = createBox();
      }
      if (this.relativeTarget && this.relativeTargetOrigin && this.relativeParent && this.relativeParent.target) {
        this.forceRelativeParentToResolveTarget();
        calcRelativeBox(this.target, this.relativeTarget, this.relativeParent.target);
      } else if (this.targetDelta) {
        if (Boolean(this.resumingFrom)) {
          this.target = this.applyTransform(this.layout.layoutBox);
        } else {
          copyBoxInto(this.target, this.layout.layoutBox);
        }
        applyBoxDelta(this.target, this.targetDelta);
      } else {
        copyBoxInto(this.target, this.layout.layoutBox);
      }
      if (this.attemptToResolveRelativeTarget) {
        this.attemptToResolveRelativeTarget = false;
        const relativeParent = this.getClosestProjectingParent();
        if (relativeParent && Boolean(relativeParent.resumingFrom) === Boolean(this.resumingFrom) && !relativeParent.options.layoutScroll && relativeParent.target && this.animationProgress !== 1) {
          this.relativeParent = relativeParent;
          this.forceRelativeParentToResolveTarget();
          this.relativeTarget = createBox();
          this.relativeTargetOrigin = createBox();
          calcRelativePosition(this.relativeTargetOrigin, this.target, relativeParent.target);
          copyBoxInto(this.relativeTarget, this.relativeTargetOrigin);
        } else {
          this.relativeParent = this.relativeTarget = void 0;
        }
      }
      if (isDebug) {
        metrics.resolvedTargetDeltas++;
      }
    }
    getClosestProjectingParent() {
      if (!this.parent || hasScale(this.parent.latestValues) || has2DTranslate(this.parent.latestValues)) {
        return void 0;
      }
      if (this.parent.isProjecting()) {
        return this.parent;
      } else {
        return this.parent.getClosestProjectingParent();
      }
    }
    isProjecting() {
      return Boolean((this.relativeTarget || this.targetDelta || this.options.layoutRoot) && this.layout);
    }
    calcProjection() {
      var _a;
      const lead = this.getLead();
      const isShared = Boolean(this.resumingFrom) || this !== lead;
      let canSkip = true;
      if (this.isProjectionDirty || ((_a = this.parent) === null || _a === void 0 ? void 0 : _a.isProjectionDirty)) {
        canSkip = false;
      }
      if (isShared && (this.isSharedProjectionDirty || this.isTransformDirty)) {
        canSkip = false;
      }
      if (this.resolvedRelativeTargetAt === frameData.timestamp) {
        canSkip = false;
      }
      if (canSkip)
        return;
      const { layout: layout2, layoutId } = this.options;
      this.isTreeAnimating = Boolean(this.parent && this.parent.isTreeAnimating || this.currentAnimation || this.pendingAnimation);
      if (!this.isTreeAnimating) {
        this.targetDelta = this.relativeTarget = void 0;
      }
      if (!this.layout || !(layout2 || layoutId))
        return;
      copyBoxInto(this.layoutCorrected, this.layout.layoutBox);
      const prevTreeScaleX = this.treeScale.x;
      const prevTreeScaleY = this.treeScale.y;
      applyTreeDeltas(this.layoutCorrected, this.treeScale, this.path, isShared);
      if (lead.layout && !lead.target && (this.treeScale.x !== 1 || this.treeScale.y !== 1)) {
        lead.target = lead.layout.layoutBox;
        lead.targetWithTransforms = createBox();
      }
      const { target } = lead;
      if (!target) {
        if (this.prevProjectionDelta) {
          this.createProjectionDeltas();
          this.scheduleRender();
        }
        return;
      }
      if (!this.projectionDelta || !this.prevProjectionDelta) {
        this.createProjectionDeltas();
      } else {
        copyAxisDeltaInto(this.prevProjectionDelta.x, this.projectionDelta.x);
        copyAxisDeltaInto(this.prevProjectionDelta.y, this.projectionDelta.y);
      }
      calcBoxDelta(this.projectionDelta, this.layoutCorrected, target, this.latestValues);
      if (this.treeScale.x !== prevTreeScaleX || this.treeScale.y !== prevTreeScaleY || !axisDeltaEquals(this.projectionDelta.x, this.prevProjectionDelta.x) || !axisDeltaEquals(this.projectionDelta.y, this.prevProjectionDelta.y)) {
        this.hasProjected = true;
        this.scheduleRender();
        this.notifyListeners("projectionUpdate", target);
      }
      if (isDebug) {
        metrics.recalculatedProjection++;
      }
    }
    hide() {
      this.isVisible = false;
    }
    show() {
      this.isVisible = true;
    }
    scheduleRender(notifyAll2 = true) {
      var _a;
      (_a = this.options.visualElement) === null || _a === void 0 ? void 0 : _a.scheduleRender();
      if (notifyAll2) {
        const stack = this.getStack();
        stack && stack.scheduleRender();
      }
      if (this.resumingFrom && !this.resumingFrom.instance) {
        this.resumingFrom = void 0;
      }
    }
    createProjectionDeltas() {
      this.prevProjectionDelta = createDelta();
      this.projectionDelta = createDelta();
      this.projectionDeltaWithTransform = createDelta();
    }
    setAnimationOrigin(delta, hasOnlyRelativeTargetChanged = false) {
      const snapshot = this.snapshot;
      const snapshotLatestValues = snapshot ? snapshot.latestValues : {};
      const mixedValues = { ...this.latestValues };
      const targetDelta = createDelta();
      if (!this.relativeParent || !this.relativeParent.options.layoutRoot) {
        this.relativeTarget = this.relativeTargetOrigin = void 0;
      }
      this.attemptToResolveRelativeTarget = !hasOnlyRelativeTargetChanged;
      const relativeLayout = createBox();
      const snapshotSource = snapshot ? snapshot.source : void 0;
      const layoutSource = this.layout ? this.layout.source : void 0;
      const isSharedLayoutAnimation = snapshotSource !== layoutSource;
      const stack = this.getStack();
      const isOnlyMember = !stack || stack.members.length <= 1;
      const shouldCrossfadeOpacity = Boolean(isSharedLayoutAnimation && !isOnlyMember && this.options.crossfade === true && !this.path.some(hasOpacityCrossfade));
      this.animationProgress = 0;
      let prevRelativeTarget;
      this.mixTargetDelta = (latest) => {
        const progress2 = latest / 1e3;
        mixAxisDelta(targetDelta.x, delta.x, progress2);
        mixAxisDelta(targetDelta.y, delta.y, progress2);
        this.setTargetDelta(targetDelta);
        if (this.relativeTarget && this.relativeTargetOrigin && this.layout && this.relativeParent && this.relativeParent.layout) {
          calcRelativePosition(relativeLayout, this.layout.layoutBox, this.relativeParent.layout.layoutBox);
          mixBox(this.relativeTarget, this.relativeTargetOrigin, relativeLayout, progress2);
          if (prevRelativeTarget && boxEquals(this.relativeTarget, prevRelativeTarget)) {
            this.isProjectionDirty = false;
          }
          if (!prevRelativeTarget)
            prevRelativeTarget = createBox();
          copyBoxInto(prevRelativeTarget, this.relativeTarget);
        }
        if (isSharedLayoutAnimation) {
          this.animationValues = mixedValues;
          mixValues(mixedValues, snapshotLatestValues, this.latestValues, progress2, shouldCrossfadeOpacity, isOnlyMember);
        }
        this.root.scheduleUpdateProjection();
        this.scheduleRender();
        this.animationProgress = progress2;
      };
      this.mixTargetDelta(this.options.layoutRoot ? 1e3 : 0);
    }
    startAnimation(options) {
      this.notifyListeners("animationStart");
      this.currentAnimation && this.currentAnimation.stop();
      if (this.resumingFrom && this.resumingFrom.currentAnimation) {
        this.resumingFrom.currentAnimation.stop();
      }
      if (this.pendingAnimation) {
        cancelFrame(this.pendingAnimation);
        this.pendingAnimation = void 0;
      }
      this.pendingAnimation = frame.update(() => {
        globalProjectionState.hasAnimatedSinceResize = true;
        this.currentAnimation = animateSingleValue(0, animationTarget, {
          ...options,
          onUpdate: (latest) => {
            this.mixTargetDelta(latest);
            options.onUpdate && options.onUpdate(latest);
          },
          onComplete: () => {
            options.onComplete && options.onComplete();
            this.completeAnimation();
          }
        });
        if (this.resumingFrom) {
          this.resumingFrom.currentAnimation = this.currentAnimation;
        }
        this.pendingAnimation = void 0;
      });
    }
    completeAnimation() {
      if (this.resumingFrom) {
        this.resumingFrom.currentAnimation = void 0;
        this.resumingFrom.preserveOpacity = void 0;
      }
      const stack = this.getStack();
      stack && stack.exitAnimationComplete();
      this.resumingFrom = this.currentAnimation = this.animationValues = void 0;
      this.notifyListeners("animationComplete");
    }
    finishAnimation() {
      if (this.currentAnimation) {
        this.mixTargetDelta && this.mixTargetDelta(animationTarget);
        this.currentAnimation.stop();
      }
      this.completeAnimation();
    }
    applyTransformsToTarget() {
      const lead = this.getLead();
      let { targetWithTransforms, target, layout: layout2, latestValues } = lead;
      if (!targetWithTransforms || !target || !layout2)
        return;
      if (this !== lead && this.layout && layout2 && shouldAnimatePositionOnly(this.options.animationType, this.layout.layoutBox, layout2.layoutBox)) {
        target = this.target || createBox();
        const xLength = calcLength(this.layout.layoutBox.x);
        target.x.min = lead.target.x.min;
        target.x.max = target.x.min + xLength;
        const yLength = calcLength(this.layout.layoutBox.y);
        target.y.min = lead.target.y.min;
        target.y.max = target.y.min + yLength;
      }
      copyBoxInto(targetWithTransforms, target);
      transformBox(targetWithTransforms, latestValues);
      calcBoxDelta(this.projectionDeltaWithTransform, this.layoutCorrected, targetWithTransforms, latestValues);
    }
    registerSharedNode(layoutId, node) {
      if (!this.sharedNodes.has(layoutId)) {
        this.sharedNodes.set(layoutId, new NodeStack());
      }
      const stack = this.sharedNodes.get(layoutId);
      stack.add(node);
      const config = node.options.initialPromotionConfig;
      node.promote({
        transition: config ? config.transition : void 0,
        preserveFollowOpacity: config && config.shouldPreserveFollowOpacity ? config.shouldPreserveFollowOpacity(node) : void 0
      });
    }
    isLead() {
      const stack = this.getStack();
      return stack ? stack.lead === this : true;
    }
    getLead() {
      var _a;
      const { layoutId } = this.options;
      return layoutId ? ((_a = this.getStack()) === null || _a === void 0 ? void 0 : _a.lead) || this : this;
    }
    getPrevLead() {
      var _a;
      const { layoutId } = this.options;
      return layoutId ? (_a = this.getStack()) === null || _a === void 0 ? void 0 : _a.prevLead : void 0;
    }
    getStack() {
      const { layoutId } = this.options;
      if (layoutId)
        return this.root.sharedNodes.get(layoutId);
    }
    promote({ needsReset, transition, preserveFollowOpacity } = {}) {
      const stack = this.getStack();
      if (stack)
        stack.promote(this, preserveFollowOpacity);
      if (needsReset) {
        this.projectionDelta = void 0;
        this.needsReset = true;
      }
      if (transition)
        this.setOptions({ transition });
    }
    relegate() {
      const stack = this.getStack();
      if (stack) {
        return stack.relegate(this);
      } else {
        return false;
      }
    }
    resetSkewAndRotation() {
      const { visualElement } = this.options;
      if (!visualElement)
        return;
      let hasDistortingTransform = false;
      const { latestValues } = visualElement;
      if (latestValues.z || latestValues.rotate || latestValues.rotateX || latestValues.rotateY || latestValues.rotateZ || latestValues.skewX || latestValues.skewY) {
        hasDistortingTransform = true;
      }
      if (!hasDistortingTransform)
        return;
      const resetValues = {};
      if (latestValues.z) {
        resetDistortingTransform("z", visualElement, resetValues, this.animationValues);
      }
      for (let i = 0; i < transformAxes.length; i++) {
        resetDistortingTransform(`rotate${transformAxes[i]}`, visualElement, resetValues, this.animationValues);
        resetDistortingTransform(`skew${transformAxes[i]}`, visualElement, resetValues, this.animationValues);
      }
      visualElement.render();
      for (const key in resetValues) {
        visualElement.setStaticValue(key, resetValues[key]);
        if (this.animationValues) {
          this.animationValues[key] = resetValues[key];
        }
      }
      visualElement.scheduleRender();
    }
    getProjectionStyles(styleProp) {
      var _a, _b;
      if (!this.instance || this.isSVG)
        return void 0;
      if (!this.isVisible) {
        return hiddenVisibility;
      }
      const styles = {
        visibility: ""
      };
      const transformTemplate = this.getTransformTemplate();
      if (this.needsReset) {
        this.needsReset = false;
        styles.opacity = "";
        styles.pointerEvents = resolveMotionValue(styleProp === null || styleProp === void 0 ? void 0 : styleProp.pointerEvents) || "";
        styles.transform = transformTemplate ? transformTemplate(this.latestValues, "") : "none";
        return styles;
      }
      const lead = this.getLead();
      if (!this.projectionDelta || !this.layout || !lead.target) {
        const emptyStyles = {};
        if (this.options.layoutId) {
          emptyStyles.opacity = this.latestValues.opacity !== void 0 ? this.latestValues.opacity : 1;
          emptyStyles.pointerEvents = resolveMotionValue(styleProp === null || styleProp === void 0 ? void 0 : styleProp.pointerEvents) || "";
        }
        if (this.hasProjected && !hasTransform(this.latestValues)) {
          emptyStyles.transform = transformTemplate ? transformTemplate({}, "") : "none";
          this.hasProjected = false;
        }
        return emptyStyles;
      }
      const valuesToRender = lead.animationValues || lead.latestValues;
      this.applyTransformsToTarget();
      styles.transform = buildProjectionTransform(this.projectionDeltaWithTransform, this.treeScale, valuesToRender);
      if (transformTemplate) {
        styles.transform = transformTemplate(valuesToRender, styles.transform);
      }
      const { x, y } = this.projectionDelta;
      styles.transformOrigin = `${x.origin * 100}% ${y.origin * 100}% 0`;
      if (lead.animationValues) {
        styles.opacity = lead === this ? (_b = (_a = valuesToRender.opacity) !== null && _a !== void 0 ? _a : this.latestValues.opacity) !== null && _b !== void 0 ? _b : 1 : this.preserveOpacity ? this.latestValues.opacity : valuesToRender.opacityExit;
      } else {
        styles.opacity = lead === this ? valuesToRender.opacity !== void 0 ? valuesToRender.opacity : "" : valuesToRender.opacityExit !== void 0 ? valuesToRender.opacityExit : 0;
      }
      for (const key in scaleCorrectors) {
        if (valuesToRender[key] === void 0)
          continue;
        const { correct, applyTo } = scaleCorrectors[key];
        const corrected = styles.transform === "none" ? valuesToRender[key] : correct(valuesToRender[key], lead);
        if (applyTo) {
          const num = applyTo.length;
          for (let i = 0; i < num; i++) {
            styles[applyTo[i]] = corrected;
          }
        } else {
          styles[key] = corrected;
        }
      }
      if (this.options.layoutId) {
        styles.pointerEvents = lead === this ? resolveMotionValue(styleProp === null || styleProp === void 0 ? void 0 : styleProp.pointerEvents) || "" : "none";
      }
      return styles;
    }
    clearSnapshot() {
      this.resumeFrom = this.snapshot = void 0;
    }
    // Only run on root
    resetTree() {
      this.root.nodes.forEach((node) => {
        var _a;
        return (_a = node.currentAnimation) === null || _a === void 0 ? void 0 : _a.stop();
      });
      this.root.nodes.forEach(clearMeasurements);
      this.root.sharedNodes.clear();
    }
  };
}
function updateLayout(node) {
  node.updateLayout();
}
function notifyLayoutUpdate(node) {
  var _a;
  const snapshot = ((_a = node.resumeFrom) === null || _a === void 0 ? void 0 : _a.snapshot) || node.snapshot;
  if (node.isLead() && node.layout && snapshot && node.hasListeners("didUpdate")) {
    const { layoutBox: layout2, measuredBox: measuredLayout } = node.layout;
    const { animationType } = node.options;
    const isShared = snapshot.source !== node.layout.source;
    if (animationType === "size") {
      eachAxis((axis) => {
        const axisSnapshot = isShared ? snapshot.measuredBox[axis] : snapshot.layoutBox[axis];
        const length = calcLength(axisSnapshot);
        axisSnapshot.min = layout2[axis].min;
        axisSnapshot.max = axisSnapshot.min + length;
      });
    } else if (shouldAnimatePositionOnly(animationType, snapshot.layoutBox, layout2)) {
      eachAxis((axis) => {
        const axisSnapshot = isShared ? snapshot.measuredBox[axis] : snapshot.layoutBox[axis];
        const length = calcLength(layout2[axis]);
        axisSnapshot.max = axisSnapshot.min + length;
        if (node.relativeTarget && !node.currentAnimation) {
          node.isProjectionDirty = true;
          node.relativeTarget[axis].max = node.relativeTarget[axis].min + length;
        }
      });
    }
    const layoutDelta = createDelta();
    calcBoxDelta(layoutDelta, layout2, snapshot.layoutBox);
    const visualDelta = createDelta();
    if (isShared) {
      calcBoxDelta(visualDelta, node.applyTransform(measuredLayout, true), snapshot.measuredBox);
    } else {
      calcBoxDelta(visualDelta, layout2, snapshot.layoutBox);
    }
    const hasLayoutChanged = !isDeltaZero(layoutDelta);
    let hasRelativeTargetChanged = false;
    if (!node.resumeFrom) {
      const relativeParent = node.getClosestProjectingParent();
      if (relativeParent && !relativeParent.resumeFrom) {
        const { snapshot: parentSnapshot, layout: parentLayout } = relativeParent;
        if (parentSnapshot && parentLayout) {
          const relativeSnapshot = createBox();
          calcRelativePosition(relativeSnapshot, snapshot.layoutBox, parentSnapshot.layoutBox);
          const relativeLayout = createBox();
          calcRelativePosition(relativeLayout, layout2, parentLayout.layoutBox);
          if (!boxEqualsRounded(relativeSnapshot, relativeLayout)) {
            hasRelativeTargetChanged = true;
          }
          if (relativeParent.options.layoutRoot) {
            node.relativeTarget = relativeLayout;
            node.relativeTargetOrigin = relativeSnapshot;
            node.relativeParent = relativeParent;
          }
        }
      }
    }
    node.notifyListeners("didUpdate", {
      layout: layout2,
      snapshot,
      delta: visualDelta,
      layoutDelta,
      hasLayoutChanged,
      hasRelativeTargetChanged
    });
  } else if (node.isLead()) {
    const { onExitComplete } = node.options;
    onExitComplete && onExitComplete();
  }
  node.options.transition = void 0;
}
function propagateDirtyNodes(node) {
  if (isDebug) {
    metrics.totalNodes++;
  }
  if (!node.parent)
    return;
  if (!node.isProjecting()) {
    node.isProjectionDirty = node.parent.isProjectionDirty;
  }
  node.isSharedProjectionDirty || (node.isSharedProjectionDirty = Boolean(node.isProjectionDirty || node.parent.isProjectionDirty || node.parent.isSharedProjectionDirty));
  node.isTransformDirty || (node.isTransformDirty = node.parent.isTransformDirty);
}
function cleanDirtyNodes(node) {
  node.isProjectionDirty = node.isSharedProjectionDirty = node.isTransformDirty = false;
}
function clearSnapshot(node) {
  node.clearSnapshot();
}
function clearMeasurements(node) {
  node.clearMeasurements();
}
function clearIsLayoutDirty(node) {
  node.isLayoutDirty = false;
}
function resetTransformStyle(node) {
  const { visualElement } = node.options;
  if (visualElement && visualElement.getProps().onBeforeLayoutMeasure) {
    visualElement.notify("BeforeLayoutMeasure");
  }
  node.resetTransform();
}
function finishAnimation(node) {
  node.finishAnimation();
  node.targetDelta = node.relativeTarget = node.target = void 0;
  node.isProjectionDirty = true;
}
function resolveTargetDelta(node) {
  node.resolveTargetDelta();
}
function calcProjection(node) {
  node.calcProjection();
}
function resetSkewAndRotation(node) {
  node.resetSkewAndRotation();
}
function removeLeadSnapshots(stack) {
  stack.removeLeadSnapshot();
}
function mixAxisDelta(output, delta, p) {
  output.translate = mixNumber(delta.translate, 0, p);
  output.scale = mixNumber(delta.scale, 1, p);
  output.origin = delta.origin;
  output.originPoint = delta.originPoint;
}
function mixAxis(output, from, to, p) {
  output.min = mixNumber(from.min, to.min, p);
  output.max = mixNumber(from.max, to.max, p);
}
function mixBox(output, from, to, p) {
  mixAxis(output.x, from.x, to.x, p);
  mixAxis(output.y, from.y, to.y, p);
}
function hasOpacityCrossfade(node) {
  return node.animationValues && node.animationValues.opacityExit !== void 0;
}
var defaultLayoutTransition = {
  duration: 0.45,
  ease: [0.4, 0, 0.1, 1]
};
var userAgentContains = (string) => typeof navigator !== "undefined" && navigator.userAgent && navigator.userAgent.toLowerCase().includes(string);
var roundPoint = userAgentContains("applewebkit/") && !userAgentContains("chrome/") ? Math.round : noop;
function roundAxis(axis) {
  axis.min = roundPoint(axis.min);
  axis.max = roundPoint(axis.max);
}
function roundBox(box) {
  roundAxis(box.x);
  roundAxis(box.y);
}
function shouldAnimatePositionOnly(animationType, snapshot, layout2) {
  return animationType === "position" || animationType === "preserve-aspect" && !isNear(aspectRatio(snapshot), aspectRatio(layout2), 0.2);
}
function checkNodeWasScrollRoot(node) {
  var _a;
  return node !== node.root && ((_a = node.scroll) === null || _a === void 0 ? void 0 : _a.wasRoot);
}

// node_modules/framer-motion/dist/es/projection/node/DocumentProjectionNode.mjs
var DocumentProjectionNode = createProjectionNode2({
  attachResizeListener: (ref, notify2) => addDomEvent(ref, "resize", notify2),
  measureScroll: () => ({
    x: document.documentElement.scrollLeft || document.body.scrollLeft,
    y: document.documentElement.scrollTop || document.body.scrollTop
  }),
  checkIsScrollRoot: () => true
});

// node_modules/framer-motion/dist/es/projection/node/HTMLProjectionNode.mjs
var rootProjectionNode = {
  current: void 0
};
var HTMLProjectionNode = createProjectionNode2({
  measureScroll: (instance) => ({
    x: instance.scrollLeft,
    y: instance.scrollTop
  }),
  defaultParent: () => {
    if (!rootProjectionNode.current) {
      const documentNode = new DocumentProjectionNode({});
      documentNode.mount(window);
      documentNode.setOptions({ layoutScroll: true });
      rootProjectionNode.current = documentNode;
    }
    return rootProjectionNode.current;
  },
  resetTransform: (instance, value) => {
    instance.style.transform = value !== void 0 ? value : "none";
  },
  checkIsScrollRoot: (instance) => Boolean(window.getComputedStyle(instance).position === "fixed")
});

// node_modules/framer-motion/dist/es/motion/features/drag.mjs
var drag = {
  pan: {
    Feature: PanGesture
  },
  drag: {
    Feature: DragGesture,
    ProjectionNode: HTMLProjectionNode,
    MeasureLayout
  }
};

// node_modules/framer-motion/dist/es/gestures/hover.mjs
function handleHoverEvent(node, event, lifecycle) {
  const { props } = node;
  if (node.animationState && props.whileHover) {
    node.animationState.setActive("whileHover", lifecycle === "Start");
  }
  const eventName = "onHover" + lifecycle;
  const callback = props[eventName];
  if (callback) {
    frame.postRender(() => callback(event, extractEventInfo(event)));
  }
}
var HoverGesture = class extends Feature {
  mount() {
    const { current } = this.node;
    if (!current)
      return;
    this.unmount = hover(current, (startEvent) => {
      handleHoverEvent(this.node, startEvent, "Start");
      return (endEvent) => handleHoverEvent(this.node, endEvent, "End");
    });
  }
  unmount() {
  }
};

// node_modules/framer-motion/dist/es/gestures/focus.mjs
var FocusGesture = class extends Feature {
  constructor() {
    super(...arguments);
    this.isActive = false;
  }
  onFocus() {
    let isFocusVisible = false;
    try {
      isFocusVisible = this.node.current.matches(":focus-visible");
    } catch (e) {
      isFocusVisible = true;
    }
    if (!isFocusVisible || !this.node.animationState)
      return;
    this.node.animationState.setActive("whileFocus", true);
    this.isActive = true;
  }
  onBlur() {
    if (!this.isActive || !this.node.animationState)
      return;
    this.node.animationState.setActive("whileFocus", false);
    this.isActive = false;
  }
  mount() {
    this.unmount = pipe(addDomEvent(this.node.current, "focus", () => this.onFocus()), addDomEvent(this.node.current, "blur", () => this.onBlur()));
  }
  unmount() {
  }
};

// node_modules/framer-motion/dist/es/gestures/press.mjs
function handlePressEvent(node, event, lifecycle) {
  const { props } = node;
  if (node.animationState && props.whileTap) {
    node.animationState.setActive("whileTap", lifecycle === "Start");
  }
  const eventName = "onTap" + (lifecycle === "End" ? "" : lifecycle);
  const callback = props[eventName];
  if (callback) {
    frame.postRender(() => callback(event, extractEventInfo(event)));
  }
}
var PressGesture = class extends Feature {
  mount() {
    const { current } = this.node;
    if (!current)
      return;
    this.unmount = press(current, (startEvent) => {
      handlePressEvent(this.node, startEvent, "Start");
      return (endEvent, { success }) => handlePressEvent(this.node, endEvent, success ? "End" : "Cancel");
    }, { useGlobalTarget: this.node.props.globalTapTarget });
  }
  unmount() {
  }
};

// node_modules/framer-motion/dist/es/motion/features/viewport/observers.mjs
var observerCallbacks = /* @__PURE__ */ new WeakMap();
var observers = /* @__PURE__ */ new WeakMap();
var fireObserverCallback = (entry) => {
  const callback = observerCallbacks.get(entry.target);
  callback && callback(entry);
};
var fireAllObserverCallbacks = (entries) => {
  entries.forEach(fireObserverCallback);
};
function initIntersectionObserver({ root, ...options }) {
  const lookupRoot = root || document;
  if (!observers.has(lookupRoot)) {
    observers.set(lookupRoot, {});
  }
  const rootObservers = observers.get(lookupRoot);
  const key = JSON.stringify(options);
  if (!rootObservers[key]) {
    rootObservers[key] = new IntersectionObserver(fireAllObserverCallbacks, { root, ...options });
  }
  return rootObservers[key];
}
function observeIntersection(element, options, callback) {
  const rootInteresectionObserver = initIntersectionObserver(options);
  observerCallbacks.set(element, callback);
  rootInteresectionObserver.observe(element);
  return () => {
    observerCallbacks.delete(element);
    rootInteresectionObserver.unobserve(element);
  };
}

// node_modules/framer-motion/dist/es/motion/features/viewport/index.mjs
var thresholdNames = {
  some: 0,
  all: 1
};
var InViewFeature = class extends Feature {
  constructor() {
    super(...arguments);
    this.hasEnteredView = false;
    this.isInView = false;
  }
  startObserver() {
    this.unmount();
    const { viewport = {} } = this.node.getProps();
    const { root, margin: rootMargin, amount = "some", once } = viewport;
    const options = {
      root: root ? root.current : void 0,
      rootMargin,
      threshold: typeof amount === "number" ? amount : thresholdNames[amount]
    };
    const onIntersectionUpdate = (entry) => {
      const { isIntersecting } = entry;
      if (this.isInView === isIntersecting)
        return;
      this.isInView = isIntersecting;
      if (once && !isIntersecting && this.hasEnteredView) {
        return;
      } else if (isIntersecting) {
        this.hasEnteredView = true;
      }
      if (this.node.animationState) {
        this.node.animationState.setActive("whileInView", isIntersecting);
      }
      const { onViewportEnter, onViewportLeave } = this.node.getProps();
      const callback = isIntersecting ? onViewportEnter : onViewportLeave;
      callback && callback(entry);
    };
    return observeIntersection(this.node.current, options, onIntersectionUpdate);
  }
  mount() {
    this.startObserver();
  }
  update() {
    if (typeof IntersectionObserver === "undefined")
      return;
    const { props, prevProps } = this.node;
    const hasOptionsChanged = ["amount", "margin", "root"].some(hasViewportOptionChanged(props, prevProps));
    if (hasOptionsChanged) {
      this.startObserver();
    }
  }
  unmount() {
  }
};
function hasViewportOptionChanged({ viewport = {} }, { viewport: prevViewport = {} } = {}) {
  return (name) => viewport[name] !== prevViewport[name];
}

// node_modules/framer-motion/dist/es/motion/features/gestures.mjs
var gestureAnimations = {
  inView: {
    Feature: InViewFeature
  },
  tap: {
    Feature: PressGesture
  },
  focus: {
    Feature: FocusGesture
  },
  hover: {
    Feature: HoverGesture
  }
};

// node_modules/framer-motion/dist/es/motion/features/layout.mjs
var layout = {
  layout: {
    ProjectionNode: HTMLProjectionNode,
    MeasureLayout
  }
};

// node_modules/framer-motion/dist/es/render/dom/create-visual-element.mjs
var import_react29 = require("react");

// node_modules/framer-motion/dist/es/utils/reduced-motion/state.mjs
var prefersReducedMotion = { current: null };
var hasReducedMotionListener = { current: false };

// node_modules/framer-motion/dist/es/utils/reduced-motion/index.mjs
function initPrefersReducedMotion() {
  hasReducedMotionListener.current = true;
  if (!isBrowser)
    return;
  if (window.matchMedia) {
    const motionMediaQuery = window.matchMedia("(prefers-reduced-motion)");
    const setReducedMotionPreferences = () => prefersReducedMotion.current = motionMediaQuery.matches;
    motionMediaQuery.addListener(setReducedMotionPreferences);
    setReducedMotionPreferences();
  } else {
    prefersReducedMotion.current = false;
  }
}

// node_modules/framer-motion/dist/es/render/dom/value-types/find.mjs
var valueTypes = [...dimensionValueTypes, color, complex];
var findValueType = (v) => valueTypes.find(testValueType(v));

// node_modules/framer-motion/dist/es/render/store.mjs
var visualElementStore = /* @__PURE__ */ new WeakMap();

// node_modules/framer-motion/dist/es/render/utils/motion-values.mjs
function updateMotionValuesFromProps(element, next, prev) {
  for (const key in next) {
    const nextValue = next[key];
    const prevValue = prev[key];
    if (isMotionValue(nextValue)) {
      element.addValue(key, nextValue);
      if (false) {
        warnOnce(nextValue.version === "11.18.2", `Attempting to mix Motion versions ${nextValue.version} with 11.18.2 may not work as expected.`);
      }
    } else if (isMotionValue(prevValue)) {
      element.addValue(key, motionValue(nextValue, { owner: element }));
    } else if (prevValue !== nextValue) {
      if (element.hasValue(key)) {
        const existingValue = element.getValue(key);
        if (existingValue.liveStyle === true) {
          existingValue.jump(nextValue);
        } else if (!existingValue.hasAnimated) {
          existingValue.set(nextValue);
        }
      } else {
        const latestValue = element.getStaticValue(key);
        element.addValue(key, motionValue(latestValue !== void 0 ? latestValue : nextValue, { owner: element }));
      }
    }
  }
  for (const key in prev) {
    if (next[key] === void 0)
      element.removeValue(key);
  }
  return next;
}

// node_modules/framer-motion/dist/es/render/VisualElement.mjs
var propEventHandlers = [
  "AnimationStart",
  "AnimationComplete",
  "Update",
  "BeforeLayoutMeasure",
  "LayoutMeasure",
  "LayoutAnimationStart",
  "LayoutAnimationComplete"
];
var VisualElement = class {
  /**
   * This method takes React props and returns found MotionValues. For example, HTML
   * MotionValues will be found within the style prop, whereas for Three.js within attribute arrays.
   *
   * This isn't an abstract method as it needs calling in the constructor, but it is
   * intended to be one.
   */
  scrapeMotionValuesFromProps(_props, _prevProps, _visualElement) {
    return {};
  }
  constructor({ parent, props, presenceContext, reducedMotionConfig, blockInitialAnimation, visualState }, options = {}) {
    this.current = null;
    this.children = /* @__PURE__ */ new Set();
    this.isVariantNode = false;
    this.isControllingVariants = false;
    this.shouldReduceMotion = null;
    this.values = /* @__PURE__ */ new Map();
    this.KeyframeResolver = KeyframeResolver;
    this.features = {};
    this.valueSubscriptions = /* @__PURE__ */ new Map();
    this.prevMotionValues = {};
    this.events = {};
    this.propEventSubscriptions = {};
    this.notifyUpdate = () => this.notify("Update", this.latestValues);
    this.render = () => {
      if (!this.current)
        return;
      this.triggerBuild();
      this.renderInstance(this.current, this.renderState, this.props.style, this.projection);
    };
    this.renderScheduledAt = 0;
    this.scheduleRender = () => {
      const now2 = time.now();
      if (this.renderScheduledAt < now2) {
        this.renderScheduledAt = now2;
        frame.render(this.render, false, true);
      }
    };
    const { latestValues, renderState, onUpdate } = visualState;
    this.onUpdate = onUpdate;
    this.latestValues = latestValues;
    this.baseTarget = { ...latestValues };
    this.initialValues = props.initial ? { ...latestValues } : {};
    this.renderState = renderState;
    this.parent = parent;
    this.props = props;
    this.presenceContext = presenceContext;
    this.depth = parent ? parent.depth + 1 : 0;
    this.reducedMotionConfig = reducedMotionConfig;
    this.options = options;
    this.blockInitialAnimation = Boolean(blockInitialAnimation);
    this.isControllingVariants = isControllingVariants(props);
    this.isVariantNode = isVariantNode(props);
    if (this.isVariantNode) {
      this.variantChildren = /* @__PURE__ */ new Set();
    }
    this.manuallyAnimateOnMount = Boolean(parent && parent.current);
    const { willChange, ...initialMotionValues } = this.scrapeMotionValuesFromProps(props, {}, this);
    for (const key in initialMotionValues) {
      const value = initialMotionValues[key];
      if (latestValues[key] !== void 0 && isMotionValue(value)) {
        value.set(latestValues[key], false);
      }
    }
  }
  mount(instance) {
    this.current = instance;
    visualElementStore.set(instance, this);
    if (this.projection && !this.projection.instance) {
      this.projection.mount(instance);
    }
    if (this.parent && this.isVariantNode && !this.isControllingVariants) {
      this.removeFromVariantTree = this.parent.addVariantChild(this);
    }
    this.values.forEach((value, key) => this.bindToMotionValue(key, value));
    if (!hasReducedMotionListener.current) {
      initPrefersReducedMotion();
    }
    this.shouldReduceMotion = this.reducedMotionConfig === "never" ? false : this.reducedMotionConfig === "always" ? true : prefersReducedMotion.current;
    if (false) {
      warnOnce(this.shouldReduceMotion !== true, "You have Reduced Motion enabled on your device. Animations may not appear as expected.");
    }
    if (this.parent)
      this.parent.children.add(this);
    this.update(this.props, this.presenceContext);
  }
  unmount() {
    visualElementStore.delete(this.current);
    this.projection && this.projection.unmount();
    cancelFrame(this.notifyUpdate);
    cancelFrame(this.render);
    this.valueSubscriptions.forEach((remove) => remove());
    this.valueSubscriptions.clear();
    this.removeFromVariantTree && this.removeFromVariantTree();
    this.parent && this.parent.children.delete(this);
    for (const key in this.events) {
      this.events[key].clear();
    }
    for (const key in this.features) {
      const feature = this.features[key];
      if (feature) {
        feature.unmount();
        feature.isMounted = false;
      }
    }
    this.current = null;
  }
  bindToMotionValue(key, value) {
    if (this.valueSubscriptions.has(key)) {
      this.valueSubscriptions.get(key)();
    }
    const valueIsTransform = transformProps.has(key);
    const removeOnChange = value.on("change", (latestValue) => {
      this.latestValues[key] = latestValue;
      this.props.onUpdate && frame.preRender(this.notifyUpdate);
      if (valueIsTransform && this.projection) {
        this.projection.isTransformDirty = true;
      }
    });
    const removeOnRenderRequest = value.on("renderRequest", this.scheduleRender);
    let removeSyncCheck;
    if (window.MotionCheckAppearSync) {
      removeSyncCheck = window.MotionCheckAppearSync(this, key, value);
    }
    this.valueSubscriptions.set(key, () => {
      removeOnChange();
      removeOnRenderRequest();
      if (removeSyncCheck)
        removeSyncCheck();
      if (value.owner)
        value.stop();
    });
  }
  sortNodePosition(other) {
    if (!this.current || !this.sortInstanceNodePosition || this.type !== other.type) {
      return 0;
    }
    return this.sortInstanceNodePosition(this.current, other.current);
  }
  updateFeatures() {
    let key = "animation";
    for (key in featureDefinitions) {
      const featureDefinition = featureDefinitions[key];
      if (!featureDefinition)
        continue;
      const { isEnabled, Feature: FeatureConstructor } = featureDefinition;
      if (!this.features[key] && FeatureConstructor && isEnabled(this.props)) {
        this.features[key] = new FeatureConstructor(this);
      }
      if (this.features[key]) {
        const feature = this.features[key];
        if (feature.isMounted) {
          feature.update();
        } else {
          feature.mount();
          feature.isMounted = true;
        }
      }
    }
  }
  triggerBuild() {
    this.build(this.renderState, this.latestValues, this.props);
  }
  /**
   * Measure the current viewport box with or without transforms.
   * Only measures axis-aligned boxes, rotate and skew must be manually
   * removed with a re-render to work.
   */
  measureViewportBox() {
    return this.current ? this.measureInstanceViewportBox(this.current, this.props) : createBox();
  }
  getStaticValue(key) {
    return this.latestValues[key];
  }
  setStaticValue(key, value) {
    this.latestValues[key] = value;
  }
  /**
   * Update the provided props. Ensure any newly-added motion values are
   * added to our map, old ones removed, and listeners updated.
   */
  update(props, presenceContext) {
    if (props.transformTemplate || this.props.transformTemplate) {
      this.scheduleRender();
    }
    this.prevProps = this.props;
    this.props = props;
    this.prevPresenceContext = this.presenceContext;
    this.presenceContext = presenceContext;
    for (let i = 0; i < propEventHandlers.length; i++) {
      const key = propEventHandlers[i];
      if (this.propEventSubscriptions[key]) {
        this.propEventSubscriptions[key]();
        delete this.propEventSubscriptions[key];
      }
      const listenerName = "on" + key;
      const listener = props[listenerName];
      if (listener) {
        this.propEventSubscriptions[key] = this.on(key, listener);
      }
    }
    this.prevMotionValues = updateMotionValuesFromProps(this, this.scrapeMotionValuesFromProps(props, this.prevProps, this), this.prevMotionValues);
    if (this.handleChildMotionValue) {
      this.handleChildMotionValue();
    }
    this.onUpdate && this.onUpdate(this);
  }
  getProps() {
    return this.props;
  }
  /**
   * Returns the variant definition with a given name.
   */
  getVariant(name) {
    return this.props.variants ? this.props.variants[name] : void 0;
  }
  /**
   * Returns the defined default transition on this component.
   */
  getDefaultTransition() {
    return this.props.transition;
  }
  getTransformPagePoint() {
    return this.props.transformPagePoint;
  }
  getClosestVariantNode() {
    return this.isVariantNode ? this : this.parent ? this.parent.getClosestVariantNode() : void 0;
  }
  /**
   * Add a child visual element to our set of children.
   */
  addVariantChild(child) {
    const closestVariantNode = this.getClosestVariantNode();
    if (closestVariantNode) {
      closestVariantNode.variantChildren && closestVariantNode.variantChildren.add(child);
      return () => closestVariantNode.variantChildren.delete(child);
    }
  }
  /**
   * Add a motion value and bind it to this visual element.
   */
  addValue(key, value) {
    const existingValue = this.values.get(key);
    if (value !== existingValue) {
      if (existingValue)
        this.removeValue(key);
      this.bindToMotionValue(key, value);
      this.values.set(key, value);
      this.latestValues[key] = value.get();
    }
  }
  /**
   * Remove a motion value and unbind any active subscriptions.
   */
  removeValue(key) {
    this.values.delete(key);
    const unsubscribe = this.valueSubscriptions.get(key);
    if (unsubscribe) {
      unsubscribe();
      this.valueSubscriptions.delete(key);
    }
    delete this.latestValues[key];
    this.removeValueFromRenderState(key, this.renderState);
  }
  /**
   * Check whether we have a motion value for this key
   */
  hasValue(key) {
    return this.values.has(key);
  }
  getValue(key, defaultValue) {
    if (this.props.values && this.props.values[key]) {
      return this.props.values[key];
    }
    let value = this.values.get(key);
    if (value === void 0 && defaultValue !== void 0) {
      value = motionValue(defaultValue === null ? void 0 : defaultValue, { owner: this });
      this.addValue(key, value);
    }
    return value;
  }
  /**
   * If we're trying to animate to a previously unencountered value,
   * we need to check for it in our state and as a last resort read it
   * directly from the instance (which might have performance implications).
   */
  readValue(key, target) {
    var _a;
    let value = this.latestValues[key] !== void 0 || !this.current ? this.latestValues[key] : (_a = this.getBaseTargetFromProps(this.props, key)) !== null && _a !== void 0 ? _a : this.readValueFromInstance(this.current, key, this.options);
    if (value !== void 0 && value !== null) {
      if (typeof value === "string" && (isNumericalString(value) || isZeroValueString(value))) {
        value = parseFloat(value);
      } else if (!findValueType(value) && complex.test(target)) {
        value = getAnimatableNone2(key, target);
      }
      this.setBaseTarget(key, isMotionValue(value) ? value.get() : value);
    }
    return isMotionValue(value) ? value.get() : value;
  }
  /**
   * Set the base target to later animate back to. This is currently
   * only hydrated on creation and when we first read a value.
   */
  setBaseTarget(key, value) {
    this.baseTarget[key] = value;
  }
  /**
   * Find the base target for a value thats been removed from all animation
   * props.
   */
  getBaseTarget(key) {
    var _a;
    const { initial } = this.props;
    let valueFromInitial;
    if (typeof initial === "string" || typeof initial === "object") {
      const variant = resolveVariantFromProps(this.props, initial, (_a = this.presenceContext) === null || _a === void 0 ? void 0 : _a.custom);
      if (variant) {
        valueFromInitial = variant[key];
      }
    }
    if (initial && valueFromInitial !== void 0) {
      return valueFromInitial;
    }
    const target = this.getBaseTargetFromProps(this.props, key);
    if (target !== void 0 && !isMotionValue(target))
      return target;
    return this.initialValues[key] !== void 0 && valueFromInitial === void 0 ? void 0 : this.baseTarget[key];
  }
  on(eventName, callback) {
    if (!this.events[eventName]) {
      this.events[eventName] = new SubscriptionManager();
    }
    return this.events[eventName].add(callback);
  }
  notify(eventName, ...args) {
    if (this.events[eventName]) {
      this.events[eventName].notify(...args);
    }
  }
};

// node_modules/framer-motion/dist/es/render/dom/DOMVisualElement.mjs
var DOMVisualElement = class extends VisualElement {
  constructor() {
    super(...arguments);
    this.KeyframeResolver = DOMKeyframesResolver;
  }
  sortInstanceNodePosition(a, b) {
    return a.compareDocumentPosition(b) & 2 ? 1 : -1;
  }
  getBaseTargetFromProps(props, key) {
    return props.style ? props.style[key] : void 0;
  }
  removeValueFromRenderState(key, { vars, style }) {
    delete vars[key];
    delete style[key];
  }
  handleChildMotionValue() {
    if (this.childSubscription) {
      this.childSubscription();
      delete this.childSubscription;
    }
    const { children } = this.props;
    if (isMotionValue(children)) {
      this.childSubscription = children.on("change", (latest) => {
        if (this.current) {
          this.current.textContent = `${latest}`;
        }
      });
    }
  }
};

// node_modules/framer-motion/dist/es/render/html/HTMLVisualElement.mjs
function getComputedStyle2(element) {
  return window.getComputedStyle(element);
}
var HTMLVisualElement = class extends DOMVisualElement {
  constructor() {
    super(...arguments);
    this.type = "html";
    this.renderInstance = renderHTML;
  }
  readValueFromInstance(instance, key) {
    if (transformProps.has(key)) {
      const defaultType = getDefaultValueType(key);
      return defaultType ? defaultType.default || 0 : 0;
    } else {
      const computedStyle = getComputedStyle2(instance);
      const value = (isCSSVariableName(key) ? computedStyle.getPropertyValue(key) : computedStyle[key]) || 0;
      return typeof value === "string" ? value.trim() : value;
    }
  }
  measureInstanceViewportBox(instance, { transformPagePoint }) {
    return measureViewportBox(instance, transformPagePoint);
  }
  build(renderState, latestValues, props) {
    buildHTMLStyles(renderState, latestValues, props.transformTemplate);
  }
  scrapeMotionValuesFromProps(props, prevProps, visualElement) {
    return scrapeMotionValuesFromProps(props, prevProps, visualElement);
  }
};

// node_modules/framer-motion/dist/es/render/svg/SVGVisualElement.mjs
var SVGVisualElement = class extends DOMVisualElement {
  constructor() {
    super(...arguments);
    this.type = "svg";
    this.isSVGTag = false;
    this.measureInstanceViewportBox = createBox;
  }
  getBaseTargetFromProps(props, key) {
    return props[key];
  }
  readValueFromInstance(instance, key) {
    if (transformProps.has(key)) {
      const defaultType = getDefaultValueType(key);
      return defaultType ? defaultType.default || 0 : 0;
    }
    key = !camelCaseAttributes.has(key) ? camelToDash(key) : key;
    return instance.getAttribute(key);
  }
  scrapeMotionValuesFromProps(props, prevProps, visualElement) {
    return scrapeMotionValuesFromProps2(props, prevProps, visualElement);
  }
  build(renderState, latestValues, props) {
    buildSVGAttrs(renderState, latestValues, this.isSVGTag, props.transformTemplate);
  }
  renderInstance(instance, renderState, styleProp, projection) {
    renderSVG(instance, renderState, styleProp, projection);
  }
  mount(instance) {
    this.isSVGTag = isSVGTag(instance.tagName);
    super.mount(instance);
  }
};

// node_modules/framer-motion/dist/es/render/dom/create-visual-element.mjs
var createDomVisualElement = (Component3, options) => {
  return isSVGComponent(Component3) ? new SVGVisualElement(options) : new HTMLVisualElement(options, {
    allowProjection: Component3 !== import_react29.Fragment
  });
};

// node_modules/framer-motion/dist/es/render/components/motion/create.mjs
var createMotionComponent = /* @__PURE__ */ createMotionComponentFactory({
  ...animations,
  ...gestureAnimations,
  ...drag,
  ...layout
}, createDomVisualElement);

// node_modules/framer-motion/dist/es/render/components/motion/proxy.mjs
var motion = /* @__PURE__ */ createDOMMotionComponentProxy(createMotionComponent);

// node_modules/framer-motion/dist/es/render/dom/features-animation.mjs
var domAnimation = {
  renderer: createDomVisualElement,
  ...animations,
  ...gestureAnimations
};

// node_modules/framer-motion/dist/es/render/dom/features-max.mjs
var domMax = {
  ...domAnimation,
  ...drag,
  ...layout
};

// node_modules/framer-motion/dist/es/render/dom/features-min.mjs
var domMin = {
  renderer: createDomVisualElement,
  ...animations
};

// node_modules/framer-motion/dist/es/utils/use-motion-value-event.mjs
var import_react30 = require("react");
function useMotionValueEvent(value, event, callback) {
  (0, import_react30.useInsertionEffect)(() => value.on(event, callback), [value, event, callback]);
}

// node_modules/framer-motion/dist/es/value/use-scroll.mjs
var import_react31 = require("react");

// node_modules/framer-motion/dist/es/render/dom/scroll/observe.mjs
function observeTimeline(update, timeline) {
  let prevProgress;
  const onFrame = () => {
    const { currentTime } = timeline;
    const percentage = currentTime === null ? 0 : currentTime.value;
    const progress2 = percentage / 100;
    if (prevProgress !== progress2) {
      update(progress2);
    }
    prevProgress = progress2;
  };
  frame.update(onFrame, true);
  return () => cancelFrame(onFrame);
}

// node_modules/framer-motion/dist/es/render/dom/resize/handle-element.mjs
var resizeHandlers = /* @__PURE__ */ new WeakMap();
var observer;
function getElementSize(target, borderBoxSize) {
  if (borderBoxSize) {
    const { inlineSize, blockSize } = borderBoxSize[0];
    return { width: inlineSize, height: blockSize };
  } else if (target instanceof SVGElement && "getBBox" in target) {
    return target.getBBox();
  } else {
    return {
      width: target.offsetWidth,
      height: target.offsetHeight
    };
  }
}
function notifyTarget({ target, contentRect, borderBoxSize }) {
  var _a;
  (_a = resizeHandlers.get(target)) === null || _a === void 0 ? void 0 : _a.forEach((handler) => {
    handler({
      target,
      contentSize: contentRect,
      get size() {
        return getElementSize(target, borderBoxSize);
      }
    });
  });
}
function notifyAll(entries) {
  entries.forEach(notifyTarget);
}
function createResizeObserver() {
  if (typeof ResizeObserver === "undefined")
    return;
  observer = new ResizeObserver(notifyAll);
}
function resizeElement(target, handler) {
  if (!observer)
    createResizeObserver();
  const elements = resolveElements(target);
  elements.forEach((element) => {
    let elementHandlers = resizeHandlers.get(element);
    if (!elementHandlers) {
      elementHandlers = /* @__PURE__ */ new Set();
      resizeHandlers.set(element, elementHandlers);
    }
    elementHandlers.add(handler);
    observer === null || observer === void 0 ? void 0 : observer.observe(element);
  });
  return () => {
    elements.forEach((element) => {
      const elementHandlers = resizeHandlers.get(element);
      elementHandlers === null || elementHandlers === void 0 ? void 0 : elementHandlers.delete(handler);
      if (!(elementHandlers === null || elementHandlers === void 0 ? void 0 : elementHandlers.size)) {
        observer === null || observer === void 0 ? void 0 : observer.unobserve(element);
      }
    });
  };
}

// node_modules/framer-motion/dist/es/render/dom/resize/handle-window.mjs
var windowCallbacks = /* @__PURE__ */ new Set();
var windowResizeHandler;
function createWindowResizeHandler() {
  windowResizeHandler = () => {
    const size = {
      width: window.innerWidth,
      height: window.innerHeight
    };
    const info = {
      target: window,
      size,
      contentSize: size
    };
    windowCallbacks.forEach((callback) => callback(info));
  };
  window.addEventListener("resize", windowResizeHandler);
}
function resizeWindow(callback) {
  windowCallbacks.add(callback);
  if (!windowResizeHandler)
    createWindowResizeHandler();
  return () => {
    windowCallbacks.delete(callback);
    if (!windowCallbacks.size && windowResizeHandler) {
      windowResizeHandler = void 0;
    }
  };
}

// node_modules/framer-motion/dist/es/render/dom/resize/index.mjs
function resize(a, b) {
  return typeof a === "function" ? resizeWindow(a) : resizeElement(a, b);
}

// node_modules/framer-motion/dist/es/render/dom/scroll/info.mjs
var maxElapsed2 = 50;
var createAxisInfo = () => ({
  current: 0,
  offset: [],
  progress: 0,
  scrollLength: 0,
  targetOffset: 0,
  targetLength: 0,
  containerLength: 0,
  velocity: 0
});
var createScrollInfo = () => ({
  time: 0,
  x: createAxisInfo(),
  y: createAxisInfo()
});
var keys = {
  x: {
    length: "Width",
    position: "Left"
  },
  y: {
    length: "Height",
    position: "Top"
  }
};
function updateAxisInfo(element, axisName, info, time2) {
  const axis = info[axisName];
  const { length, position } = keys[axisName];
  const prev = axis.current;
  const prevTime = info.time;
  axis.current = element[`scroll${position}`];
  axis.scrollLength = element[`scroll${length}`] - element[`client${length}`];
  axis.offset.length = 0;
  axis.offset[0] = 0;
  axis.offset[1] = axis.scrollLength;
  axis.progress = progress(0, axis.scrollLength, axis.current);
  const elapsed = time2 - prevTime;
  axis.velocity = elapsed > maxElapsed2 ? 0 : velocityPerSecond(axis.current - prev, elapsed);
}
function updateScrollInfo(element, info, time2) {
  updateAxisInfo(element, "x", info, time2);
  updateAxisInfo(element, "y", info, time2);
  info.time = time2;
}

// node_modules/framer-motion/dist/es/render/dom/scroll/offsets/inset.mjs
function calcInset(element, container) {
  const inset = { x: 0, y: 0 };
  let current = element;
  while (current && current !== container) {
    if (current instanceof HTMLElement) {
      inset.x += current.offsetLeft;
      inset.y += current.offsetTop;
      current = current.offsetParent;
    } else if (current.tagName === "svg") {
      const svgBoundingBox = current.getBoundingClientRect();
      current = current.parentElement;
      const parentBoundingBox = current.getBoundingClientRect();
      inset.x += svgBoundingBox.left - parentBoundingBox.left;
      inset.y += svgBoundingBox.top - parentBoundingBox.top;
    } else if (current instanceof SVGGraphicsElement) {
      const { x, y } = current.getBBox();
      inset.x += x;
      inset.y += y;
      let svg = null;
      let parent = current.parentNode;
      while (!svg) {
        if (parent.tagName === "svg") {
          svg = parent;
        }
        parent = current.parentNode;
      }
      current = svg;
    } else {
      break;
    }
  }
  return inset;
}

// node_modules/framer-motion/dist/es/render/dom/scroll/offsets/edge.mjs
var namedEdges = {
  start: 0,
  center: 0.5,
  end: 1
};
function resolveEdge(edge, length, inset = 0) {
  let delta = 0;
  if (edge in namedEdges) {
    edge = namedEdges[edge];
  }
  if (typeof edge === "string") {
    const asNumber2 = parseFloat(edge);
    if (edge.endsWith("px")) {
      delta = asNumber2;
    } else if (edge.endsWith("%")) {
      edge = asNumber2 / 100;
    } else if (edge.endsWith("vw")) {
      delta = asNumber2 / 100 * document.documentElement.clientWidth;
    } else if (edge.endsWith("vh")) {
      delta = asNumber2 / 100 * document.documentElement.clientHeight;
    } else {
      edge = asNumber2;
    }
  }
  if (typeof edge === "number") {
    delta = length * edge;
  }
  return inset + delta;
}

// node_modules/framer-motion/dist/es/render/dom/scroll/offsets/offset.mjs
var defaultOffset2 = [0, 0];
function resolveOffset(offset, containerLength, targetLength, targetInset) {
  let offsetDefinition = Array.isArray(offset) ? offset : defaultOffset2;
  let targetPoint = 0;
  let containerPoint = 0;
  if (typeof offset === "number") {
    offsetDefinition = [offset, offset];
  } else if (typeof offset === "string") {
    offset = offset.trim();
    if (offset.includes(" ")) {
      offsetDefinition = offset.split(" ");
    } else {
      offsetDefinition = [offset, namedEdges[offset] ? offset : `0`];
    }
  }
  targetPoint = resolveEdge(offsetDefinition[0], targetLength, targetInset);
  containerPoint = resolveEdge(offsetDefinition[1], containerLength);
  return targetPoint - containerPoint;
}

// node_modules/framer-motion/dist/es/render/dom/scroll/offsets/presets.mjs
var ScrollOffset = {
  Enter: [
    [0, 1],
    [1, 1]
  ],
  Exit: [
    [0, 0],
    [1, 0]
  ],
  Any: [
    [1, 0],
    [0, 1]
  ],
  All: [
    [0, 0],
    [1, 1]
  ]
};

// node_modules/framer-motion/dist/es/render/dom/scroll/offsets/index.mjs
var point = { x: 0, y: 0 };
function getTargetSize(target) {
  return "getBBox" in target && target.tagName !== "svg" ? target.getBBox() : { width: target.clientWidth, height: target.clientHeight };
}
function resolveOffsets(container, info, options) {
  const { offset: offsetDefinition = ScrollOffset.All } = options;
  const { target = container, axis = "y" } = options;
  const lengthLabel = axis === "y" ? "height" : "width";
  const inset = target !== container ? calcInset(target, container) : point;
  const targetSize = target === container ? { width: container.scrollWidth, height: container.scrollHeight } : getTargetSize(target);
  const containerSize = {
    width: container.clientWidth,
    height: container.clientHeight
  };
  info[axis].offset.length = 0;
  let hasChanged = !info[axis].interpolate;
  const numOffsets = offsetDefinition.length;
  for (let i = 0; i < numOffsets; i++) {
    const offset = resolveOffset(offsetDefinition[i], containerSize[lengthLabel], targetSize[lengthLabel], inset[axis]);
    if (!hasChanged && offset !== info[axis].interpolatorOffsets[i]) {
      hasChanged = true;
    }
    info[axis].offset[i] = offset;
  }
  if (hasChanged) {
    info[axis].interpolate = interpolate(info[axis].offset, defaultOffset(offsetDefinition), { clamp: false });
    info[axis].interpolatorOffsets = [...info[axis].offset];
  }
  info[axis].progress = clamp(0, 1, info[axis].interpolate(info[axis].current));
}

// node_modules/framer-motion/dist/es/render/dom/scroll/on-scroll-handler.mjs
function measure(container, target = container, info) {
  info.x.targetOffset = 0;
  info.y.targetOffset = 0;
  if (target !== container) {
    let node = target;
    while (node && node !== container) {
      info.x.targetOffset += node.offsetLeft;
      info.y.targetOffset += node.offsetTop;
      node = node.offsetParent;
    }
  }
  info.x.targetLength = target === container ? target.scrollWidth : target.clientWidth;
  info.y.targetLength = target === container ? target.scrollHeight : target.clientHeight;
  info.x.containerLength = container.clientWidth;
  info.y.containerLength = container.clientHeight;
  if (false) {
    if (container && target && target !== container) {
      warnOnce(getComputedStyle(container).position !== "static", "Please ensure that the container has a non-static position, like 'relative', 'fixed', or 'absolute' to ensure scroll offset is calculated correctly.");
    }
  }
}
function createOnScrollHandler(element, onScroll, info, options = {}) {
  return {
    measure: () => measure(element, options.target, info),
    update: (time2) => {
      updateScrollInfo(element, info, time2);
      if (options.offset || options.target) {
        resolveOffsets(element, info, options);
      }
    },
    notify: () => onScroll(info)
  };
}

// node_modules/framer-motion/dist/es/render/dom/scroll/track.mjs
var scrollListeners = /* @__PURE__ */ new WeakMap();
var resizeListeners = /* @__PURE__ */ new WeakMap();
var onScrollHandlers = /* @__PURE__ */ new WeakMap();
var getEventTarget = (element) => element === document.documentElement ? window : element;
function scrollInfo(onScroll, { container = document.documentElement, ...options } = {}) {
  let containerHandlers = onScrollHandlers.get(container);
  if (!containerHandlers) {
    containerHandlers = /* @__PURE__ */ new Set();
    onScrollHandlers.set(container, containerHandlers);
  }
  const info = createScrollInfo();
  const containerHandler = createOnScrollHandler(container, onScroll, info, options);
  containerHandlers.add(containerHandler);
  if (!scrollListeners.has(container)) {
    const measureAll = () => {
      for (const handler of containerHandlers)
        handler.measure();
    };
    const updateAll = () => {
      for (const handler of containerHandlers) {
        handler.update(frameData.timestamp);
      }
    };
    const notifyAll2 = () => {
      for (const handler of containerHandlers)
        handler.notify();
    };
    const listener2 = () => {
      frame.read(measureAll, false, true);
      frame.read(updateAll, false, true);
      frame.update(notifyAll2, false, true);
    };
    scrollListeners.set(container, listener2);
    const target = getEventTarget(container);
    window.addEventListener("resize", listener2, { passive: true });
    if (container !== document.documentElement) {
      resizeListeners.set(container, resize(container, listener2));
    }
    target.addEventListener("scroll", listener2, { passive: true });
  }
  const listener = scrollListeners.get(container);
  frame.read(listener, false, true);
  return () => {
    var _a;
    cancelFrame(listener);
    const currentHandlers = onScrollHandlers.get(container);
    if (!currentHandlers)
      return;
    currentHandlers.delete(containerHandler);
    if (currentHandlers.size)
      return;
    const scrollListener = scrollListeners.get(container);
    scrollListeners.delete(container);
    if (scrollListener) {
      getEventTarget(container).removeEventListener("scroll", scrollListener);
      (_a = resizeListeners.get(container)) === null || _a === void 0 ? void 0 : _a();
      window.removeEventListener("resize", scrollListener);
    }
  };
}

// node_modules/framer-motion/dist/es/render/dom/scroll/index.mjs
function scrollTimelineFallback({ source, container, axis = "y" }) {
  if (source)
    container = source;
  const currentTime = { value: 0 };
  const cancel = scrollInfo((info) => {
    currentTime.value = info[axis].progress * 100;
  }, { container, axis });
  return { currentTime, cancel };
}
var timelineCache = /* @__PURE__ */ new Map();
function getTimeline({ source, container = document.documentElement, axis = "y" } = {}) {
  if (source)
    container = source;
  if (!timelineCache.has(container)) {
    timelineCache.set(container, {});
  }
  const elementCache = timelineCache.get(container);
  if (!elementCache[axis]) {
    elementCache[axis] = supportsScrollTimeline() ? new ScrollTimeline({ source: container, axis }) : scrollTimelineFallback({ source: container, axis });
  }
  return elementCache[axis];
}
function isOnScrollWithInfo(onScroll) {
  return onScroll.length === 2;
}
function needsElementTracking(options) {
  return options && (options.target || options.offset);
}
function scrollFunction(onScroll, options) {
  if (isOnScrollWithInfo(onScroll) || needsElementTracking(options)) {
    return scrollInfo((info) => {
      onScroll(info[options.axis].progress, info);
    }, options);
  } else {
    return observeTimeline(onScroll, getTimeline(options));
  }
}
function scrollAnimation(animation, options) {
  animation.flatten();
  if (needsElementTracking(options)) {
    animation.pause();
    return scrollInfo((info) => {
      animation.time = animation.duration * info[options.axis].progress;
    }, options);
  } else {
    const timeline = getTimeline(options);
    if (animation.attachTimeline) {
      return animation.attachTimeline(timeline, (valueAnimation) => {
        valueAnimation.pause();
        return observeTimeline((progress2) => {
          valueAnimation.time = valueAnimation.duration * progress2;
        }, timeline);
      });
    } else {
      return noop;
    }
  }
}
function scroll(onScroll, { axis = "y", ...options } = {}) {
  const optionsWithDefaults = { axis, ...options };
  return typeof onScroll === "function" ? scrollFunction(onScroll, optionsWithDefaults) : scrollAnimation(onScroll, optionsWithDefaults);
}

// node_modules/framer-motion/dist/es/value/use-scroll.mjs
function refWarning(name, ref) {
  warning(Boolean(!ref || ref.current), `You have defined a ${name} options but the provided ref is not yet hydrated, probably because it's defined higher up the tree. Try calling useScroll() in the same component as the ref, or setting its \`layoutEffect: false\` option.`);
}
var createScrollMotionValues = () => ({
  scrollX: motionValue(0),
  scrollY: motionValue(0),
  scrollXProgress: motionValue(0),
  scrollYProgress: motionValue(0)
});
function useScroll({ container, target, layoutEffect = true, ...options } = {}) {
  const values = useConstant(createScrollMotionValues);
  const useLifecycleEffect = layoutEffect ? useIsomorphicLayoutEffect : import_react31.useEffect;
  useLifecycleEffect(() => {
    refWarning("target", target);
    refWarning("container", container);
    return scroll((_progress, { x, y }) => {
      values.scrollX.set(x.current);
      values.scrollXProgress.set(x.progress);
      values.scrollY.set(y.current);
      values.scrollYProgress.set(y.progress);
    }, {
      ...options,
      container: (container === null || container === void 0 ? void 0 : container.current) || void 0,
      target: (target === null || target === void 0 ? void 0 : target.current) || void 0
    });
  }, [container, target, JSON.stringify(options.offset)]);
  return values;
}

// node_modules/framer-motion/dist/es/value/scroll/use-element-scroll.mjs
function useElementScroll(ref) {
  if (false) {
    warnOnce(false, "useElementScroll is deprecated. Convert to useScroll({ container: ref }).");
  }
  return useScroll({ container: ref });
}

// node_modules/framer-motion/dist/es/value/scroll/use-viewport-scroll.mjs
function useViewportScroll() {
  if (false) {
    warnOnce(false, "useViewportScroll is deprecated. Convert to useScroll().");
  }
  return useScroll();
}

// node_modules/framer-motion/dist/es/value/use-motion-value.mjs
var import_react32 = require("react");
function useMotionValue(initial) {
  const value = useConstant(() => motionValue(initial));
  const { isStatic } = (0, import_react32.useContext)(MotionConfigContext);
  if (isStatic) {
    const [, setLatest] = (0, import_react32.useState)(initial);
    (0, import_react32.useEffect)(() => value.on("change", setLatest), []);
  }
  return value;
}

// node_modules/framer-motion/dist/es/value/use-combine-values.mjs
function useCombineMotionValues(values, combineValues) {
  const value = useMotionValue(combineValues());
  const updateValue = () => value.set(combineValues());
  updateValue();
  useIsomorphicLayoutEffect(() => {
    const scheduleUpdate = () => frame.preRender(updateValue, false, true);
    const subscriptions = values.map((v) => v.on("change", scheduleUpdate));
    return () => {
      subscriptions.forEach((unsubscribe) => unsubscribe());
      cancelFrame(updateValue);
    };
  });
  return value;
}

// node_modules/framer-motion/dist/es/value/use-motion-template.mjs
function useMotionTemplate(fragments, ...values) {
  const numFragments = fragments.length;
  function buildValue() {
    let output = ``;
    for (let i = 0; i < numFragments; i++) {
      output += fragments[i];
      const value = values[i];
      if (value) {
        output += isMotionValue(value) ? value.get() : value;
      }
    }
    return output;
  }
  return useCombineMotionValues(values.filter(isMotionValue), buildValue);
}

// node_modules/framer-motion/dist/es/value/use-spring.mjs
var import_react33 = require("react");
function toNumber(v) {
  if (typeof v === "number")
    return v;
  return parseFloat(v);
}
function useSpring(source, config = {}) {
  const { isStatic } = (0, import_react33.useContext)(MotionConfigContext);
  const activeSpringAnimation = (0, import_react33.useRef)(null);
  const value = useMotionValue(isMotionValue(source) ? toNumber(source.get()) : source);
  const latestValue = (0, import_react33.useRef)(value.get());
  const latestSetter = (0, import_react33.useRef)(() => {
  });
  const startAnimation = () => {
    const animation = activeSpringAnimation.current;
    if (animation && animation.time === 0) {
      animation.sample(frameData.delta);
    }
    stopAnimation2();
    activeSpringAnimation.current = animateValue({
      keyframes: [value.get(), latestValue.current],
      velocity: value.getVelocity(),
      type: "spring",
      restDelta: 1e-3,
      restSpeed: 0.01,
      ...config,
      onUpdate: latestSetter.current
    });
  };
  const stopAnimation2 = () => {
    if (activeSpringAnimation.current) {
      activeSpringAnimation.current.stop();
    }
  };
  (0, import_react33.useInsertionEffect)(() => {
    return value.attach((v, set) => {
      if (isStatic)
        return set(v);
      latestValue.current = v;
      latestSetter.current = set;
      frame.update(startAnimation);
      return value.get();
    }, stopAnimation2);
  }, [JSON.stringify(config)]);
  useIsomorphicLayoutEffect(() => {
    if (isMotionValue(source)) {
      return source.on("change", (v) => value.set(toNumber(v)));
    }
  }, [value]);
  return value;
}

// node_modules/framer-motion/dist/es/utils/use-animation-frame.mjs
var import_react34 = require("react");
function useAnimationFrame(callback) {
  const initialTimestamp = (0, import_react34.useRef)(0);
  const { isStatic } = (0, import_react34.useContext)(MotionConfigContext);
  (0, import_react34.useEffect)(() => {
    if (isStatic)
      return;
    const provideTimeSinceStart = ({ timestamp, delta }) => {
      if (!initialTimestamp.current)
        initialTimestamp.current = timestamp;
      callback(timestamp - initialTimestamp.current, delta);
    };
    frame.update(provideTimeSinceStart, true);
    return () => cancelFrame(provideTimeSinceStart);
  }, [callback]);
}

// node_modules/framer-motion/dist/es/value/use-time.mjs
function useTime() {
  const time2 = useMotionValue(0);
  useAnimationFrame((t) => time2.set(t));
  return time2;
}

// node_modules/framer-motion/dist/es/utils/transform.mjs
var isCustomValueType = (v) => {
  return v && typeof v === "object" && v.mix;
};
var getMixer2 = (v) => isCustomValueType(v) ? v.mix : void 0;
function transform(...args) {
  const useImmediate = !Array.isArray(args[0]);
  const argOffset = useImmediate ? 0 : -1;
  const inputValue = args[0 + argOffset];
  const inputRange = args[1 + argOffset];
  const outputRange = args[2 + argOffset];
  const options = args[3 + argOffset];
  const interpolator = interpolate(inputRange, outputRange, {
    mixer: getMixer2(outputRange[0]),
    ...options
  });
  return useImmediate ? interpolator(inputValue) : interpolator;
}

// node_modules/framer-motion/dist/es/value/use-computed.mjs
function useComputed(compute) {
  collectMotionValues.current = [];
  compute();
  const value = useCombineMotionValues(collectMotionValues.current, compute);
  collectMotionValues.current = void 0;
  return value;
}

// node_modules/framer-motion/dist/es/value/use-transform.mjs
function useTransform(input, inputRangeOrTransformer, outputRange, options) {
  if (typeof input === "function") {
    return useComputed(input);
  }
  const transformer = typeof inputRangeOrTransformer === "function" ? inputRangeOrTransformer : transform(inputRangeOrTransformer, outputRange, options);
  return Array.isArray(input) ? useListTransform(input, transformer) : useListTransform([input], ([latest]) => transformer(latest));
}
function useListTransform(values, transformer) {
  const latest = useConstant(() => []);
  return useCombineMotionValues(values, () => {
    latest.length = 0;
    const numValues = values.length;
    for (let i = 0; i < numValues; i++) {
      latest[i] = values[i].get();
    }
    return transformer(latest);
  });
}

// node_modules/framer-motion/dist/es/value/use-velocity.mjs
function useVelocity(value) {
  const velocity = useMotionValue(value.getVelocity());
  const updateVelocity = () => {
    const latest = value.getVelocity();
    velocity.set(latest);
    if (latest)
      frame.update(updateVelocity);
  };
  useMotionValueEvent(value, "change", () => {
    frame.update(updateVelocity, false, true);
  });
  return velocity;
}

// node_modules/framer-motion/dist/es/value/use-will-change/get-will-change-name.mjs
function getWillChangeName(name) {
  if (transformProps.has(name)) {
    return "transform";
  } else if (acceleratedValues.has(name)) {
    return camelToDash(name);
  }
}

// node_modules/framer-motion/dist/es/value/use-will-change/WillChangeMotionValue.mjs
var WillChangeMotionValue = class extends MotionValue {
  constructor() {
    super(...arguments);
    this.values = [];
  }
  add(name) {
    const styleName = getWillChangeName(name);
    if (styleName) {
      addUniqueItem(this.values, styleName);
      this.update();
    }
  }
  update() {
    this.set(this.values.length ? this.values.join(", ") : "auto");
  }
};

// node_modules/framer-motion/dist/es/value/use-will-change/index.mjs
function useWillChange() {
  return useConstant(() => new WillChangeMotionValue("auto"));
}

// node_modules/framer-motion/dist/es/utils/reduced-motion/use-reduced-motion.mjs
var import_react35 = require("react");
function useReducedMotion() {
  !hasReducedMotionListener.current && initPrefersReducedMotion();
  const [shouldReduceMotion] = (0, import_react35.useState)(prefersReducedMotion.current);
  if (false) {
    warnOnce(shouldReduceMotion !== true, "You have Reduced Motion enabled on your device. Animations may not appear as expected.");
  }
  return shouldReduceMotion;
}

// node_modules/framer-motion/dist/es/utils/reduced-motion/use-reduced-motion-config.mjs
var import_react36 = require("react");
function useReducedMotionConfig() {
  const reducedMotionPreference = useReducedMotion();
  const { reducedMotion } = (0, import_react36.useContext)(MotionConfigContext);
  if (reducedMotion === "never") {
    return false;
  } else if (reducedMotion === "always") {
    return true;
  } else {
    return reducedMotionPreference;
  }
}

// node_modules/framer-motion/dist/es/animation/hooks/animation-controls.mjs
function stopAnimation(visualElement) {
  visualElement.values.forEach((value) => value.stop());
}
function setVariants(visualElement, variantLabels) {
  const reversedLabels = [...variantLabels].reverse();
  reversedLabels.forEach((key) => {
    const variant = visualElement.getVariant(key);
    variant && setTarget(visualElement, variant);
    if (visualElement.variantChildren) {
      visualElement.variantChildren.forEach((child) => {
        setVariants(child, variantLabels);
      });
    }
  });
}
function setValues(visualElement, definition) {
  if (Array.isArray(definition)) {
    return setVariants(visualElement, definition);
  } else if (typeof definition === "string") {
    return setVariants(visualElement, [definition]);
  } else {
    setTarget(visualElement, definition);
  }
}
function animationControls() {
  let hasMounted = false;
  const subscribers = /* @__PURE__ */ new Set();
  const controls = {
    subscribe(visualElement) {
      subscribers.add(visualElement);
      return () => void subscribers.delete(visualElement);
    },
    start(definition, transitionOverride) {
      invariant(hasMounted, "controls.start() should only be called after a component has mounted. Consider calling within a useEffect hook.");
      const animations2 = [];
      subscribers.forEach((visualElement) => {
        animations2.push(animateVisualElement(visualElement, definition, {
          transitionOverride
        }));
      });
      return Promise.all(animations2);
    },
    set(definition) {
      invariant(hasMounted, "controls.set() should only be called after a component has mounted. Consider calling within a useEffect hook.");
      return subscribers.forEach((visualElement) => {
        setValues(visualElement, definition);
      });
    },
    stop() {
      subscribers.forEach((visualElement) => {
        stopAnimation(visualElement);
      });
    },
    mount() {
      hasMounted = true;
      return () => {
        hasMounted = false;
        controls.stop();
      };
    }
  };
  return controls;
}

// node_modules/framer-motion/dist/es/utils/use-unmount-effect.mjs
var import_react37 = require("react");
function useUnmountEffect(callback) {
  return (0, import_react37.useEffect)(() => () => callback(), []);
}

// node_modules/framer-motion/dist/es/utils/wrap.mjs
var wrap = (min, max, v) => {
  const rangeSize = max - min;
  return ((v - min) % rangeSize + rangeSize) % rangeSize + min;
};

// node_modules/framer-motion/dist/es/easing/utils/get-easing-for-segment.mjs
function getEasingForSegment(easing, i) {
  return isEasingArray(easing) ? easing[wrap(0, easing.length, i)] : easing;
}

// node_modules/framer-motion/dist/es/animation/utils/is-dom-keyframes.mjs
function isDOMKeyframes(keyframes2) {
  return typeof keyframes2 === "object" && !Array.isArray(keyframes2);
}

// node_modules/framer-motion/dist/es/animation/animate/resolve-subjects.mjs
function resolveSubjects(subject, keyframes2, scope, selectorCache) {
  if (typeof subject === "string" && isDOMKeyframes(keyframes2)) {
    return resolveElements(subject, scope, selectorCache);
  } else if (subject instanceof NodeList) {
    return Array.from(subject);
  } else if (Array.isArray(subject)) {
    return subject;
  } else {
    return [subject];
  }
}

// node_modules/framer-motion/dist/es/animation/sequence/utils/calc-repeat-duration.mjs
function calculateRepeatDuration(duration, repeat, _repeatDelay) {
  return duration * (repeat + 1);
}

// node_modules/framer-motion/dist/es/animation/sequence/utils/calc-time.mjs
function calcNextTime(current, next, prev, labels) {
  var _a;
  if (typeof next === "number") {
    return next;
  } else if (next.startsWith("-") || next.startsWith("+")) {
    return Math.max(0, current + parseFloat(next));
  } else if (next === "<") {
    return prev;
  } else {
    return (_a = labels.get(next)) !== null && _a !== void 0 ? _a : current;
  }
}

// node_modules/framer-motion/dist/es/animation/sequence/utils/edit.mjs
function eraseKeyframes(sequence, startTime, endTime) {
  for (let i = 0; i < sequence.length; i++) {
    const keyframe = sequence[i];
    if (keyframe.at > startTime && keyframe.at < endTime) {
      removeItem(sequence, keyframe);
      i--;
    }
  }
}
function addKeyframes(sequence, keyframes2, easing, offset, startTime, endTime) {
  eraseKeyframes(sequence, startTime, endTime);
  for (let i = 0; i < keyframes2.length; i++) {
    sequence.push({
      value: keyframes2[i],
      at: mixNumber(startTime, endTime, offset[i]),
      easing: getEasingForSegment(easing, i)
    });
  }
}

// node_modules/framer-motion/dist/es/animation/sequence/utils/normalize-times.mjs
function normalizeTimes(times, repeat) {
  for (let i = 0; i < times.length; i++) {
    times[i] = times[i] / (repeat + 1);
  }
}

// node_modules/framer-motion/dist/es/animation/sequence/utils/sort.mjs
function compareByTime(a, b) {
  if (a.at === b.at) {
    if (a.value === null)
      return 1;
    if (b.value === null)
      return -1;
    return 0;
  } else {
    return a.at - b.at;
  }
}

// node_modules/framer-motion/dist/es/animation/sequence/create.mjs
var defaultSegmentEasing = "easeInOut";
var MAX_REPEAT = 20;
function createAnimationsFromSequence(sequence, { defaultTransition = {}, ...sequenceTransition } = {}, scope, generators2) {
  const defaultDuration = defaultTransition.duration || 0.3;
  const animationDefinitions = /* @__PURE__ */ new Map();
  const sequences = /* @__PURE__ */ new Map();
  const elementCache = {};
  const timeLabels = /* @__PURE__ */ new Map();
  let prevTime = 0;
  let currentTime = 0;
  let totalDuration = 0;
  for (let i = 0; i < sequence.length; i++) {
    const segment = sequence[i];
    if (typeof segment === "string") {
      timeLabels.set(segment, currentTime);
      continue;
    } else if (!Array.isArray(segment)) {
      timeLabels.set(segment.name, calcNextTime(currentTime, segment.at, prevTime, timeLabels));
      continue;
    }
    let [subject, keyframes2, transition = {}] = segment;
    if (transition.at !== void 0) {
      currentTime = calcNextTime(currentTime, transition.at, prevTime, timeLabels);
    }
    let maxDuration2 = 0;
    const resolveValueSequence = (valueKeyframes, valueTransition, valueSequence, elementIndex = 0, numSubjects = 0) => {
      const valueKeyframesAsList = keyframesAsList(valueKeyframes);
      const { delay: delay2 = 0, times = defaultOffset(valueKeyframesAsList), type = "keyframes", repeat, repeatType, repeatDelay = 0, ...remainingTransition } = valueTransition;
      let { ease: ease2 = defaultTransition.ease || "easeOut", duration } = valueTransition;
      const calculatedDelay = typeof delay2 === "function" ? delay2(elementIndex, numSubjects) : delay2;
      const numKeyframes = valueKeyframesAsList.length;
      const createGenerator = isGenerator(type) ? type : generators2 === null || generators2 === void 0 ? void 0 : generators2[type];
      if (numKeyframes <= 2 && createGenerator) {
        let absoluteDelta = 100;
        if (numKeyframes === 2 && isNumberKeyframesArray(valueKeyframesAsList)) {
          const delta = valueKeyframesAsList[1] - valueKeyframesAsList[0];
          absoluteDelta = Math.abs(delta);
        }
        const springTransition = { ...remainingTransition };
        if (duration !== void 0) {
          springTransition.duration = secondsToMilliseconds(duration);
        }
        const springEasing = createGeneratorEasing(springTransition, absoluteDelta, createGenerator);
        ease2 = springEasing.ease;
        duration = springEasing.duration;
      }
      duration !== null && duration !== void 0 ? duration : duration = defaultDuration;
      const startTime = currentTime + calculatedDelay;
      if (times.length === 1 && times[0] === 0) {
        times[1] = 1;
      }
      const remainder = times.length - valueKeyframesAsList.length;
      remainder > 0 && fillOffset(times, remainder);
      valueKeyframesAsList.length === 1 && valueKeyframesAsList.unshift(null);
      if (repeat) {
        invariant(repeat < MAX_REPEAT, "Repeat count too high, must be less than 20");
        duration = calculateRepeatDuration(duration, repeat);
        const originalKeyframes = [...valueKeyframesAsList];
        const originalTimes = [...times];
        ease2 = Array.isArray(ease2) ? [...ease2] : [ease2];
        const originalEase = [...ease2];
        for (let repeatIndex = 0; repeatIndex < repeat; repeatIndex++) {
          valueKeyframesAsList.push(...originalKeyframes);
          for (let keyframeIndex = 0; keyframeIndex < originalKeyframes.length; keyframeIndex++) {
            times.push(originalTimes[keyframeIndex] + (repeatIndex + 1));
            ease2.push(keyframeIndex === 0 ? "linear" : getEasingForSegment(originalEase, keyframeIndex - 1));
          }
        }
        normalizeTimes(times, repeat);
      }
      const targetTime = startTime + duration;
      addKeyframes(valueSequence, valueKeyframesAsList, ease2, times, startTime, targetTime);
      maxDuration2 = Math.max(calculatedDelay + duration, maxDuration2);
      totalDuration = Math.max(targetTime, totalDuration);
    };
    if (isMotionValue(subject)) {
      const subjectSequence = getSubjectSequence(subject, sequences);
      resolveValueSequence(keyframes2, transition, getValueSequence("default", subjectSequence));
    } else {
      const subjects = resolveSubjects(subject, keyframes2, scope, elementCache);
      const numSubjects = subjects.length;
      for (let subjectIndex = 0; subjectIndex < numSubjects; subjectIndex++) {
        keyframes2 = keyframes2;
        transition = transition;
        const thisSubject = subjects[subjectIndex];
        const subjectSequence = getSubjectSequence(thisSubject, sequences);
        for (const key in keyframes2) {
          resolveValueSequence(keyframes2[key], getValueTransition2(transition, key), getValueSequence(key, subjectSequence), subjectIndex, numSubjects);
        }
      }
    }
    prevTime = currentTime;
    currentTime += maxDuration2;
  }
  sequences.forEach((valueSequences, element) => {
    for (const key in valueSequences) {
      const valueSequence = valueSequences[key];
      valueSequence.sort(compareByTime);
      const keyframes2 = [];
      const valueOffset = [];
      const valueEasing = [];
      for (let i = 0; i < valueSequence.length; i++) {
        const { at, value, easing } = valueSequence[i];
        keyframes2.push(value);
        valueOffset.push(progress(0, totalDuration, at));
        valueEasing.push(easing || "easeOut");
      }
      if (valueOffset[0] !== 0) {
        valueOffset.unshift(0);
        keyframes2.unshift(keyframes2[0]);
        valueEasing.unshift(defaultSegmentEasing);
      }
      if (valueOffset[valueOffset.length - 1] !== 1) {
        valueOffset.push(1);
        keyframes2.push(null);
      }
      if (!animationDefinitions.has(element)) {
        animationDefinitions.set(element, {
          keyframes: {},
          transition: {}
        });
      }
      const definition = animationDefinitions.get(element);
      definition.keyframes[key] = keyframes2;
      definition.transition[key] = {
        ...defaultTransition,
        duration: totalDuration,
        ease: valueEasing,
        times: valueOffset,
        ...sequenceTransition
      };
    }
  });
  return animationDefinitions;
}
function getSubjectSequence(subject, sequences) {
  !sequences.has(subject) && sequences.set(subject, {});
  return sequences.get(subject);
}
function getValueSequence(name, sequences) {
  if (!sequences[name])
    sequences[name] = [];
  return sequences[name];
}
function keyframesAsList(keyframes2) {
  return Array.isArray(keyframes2) ? keyframes2 : [keyframes2];
}
function getValueTransition2(transition, key) {
  return transition && transition[key] ? {
    ...transition,
    ...transition[key]
  } : { ...transition };
}
var isNumber = (keyframe) => typeof keyframe === "number";
var isNumberKeyframesArray = (keyframes2) => keyframes2.every(isNumber);

// node_modules/framer-motion/dist/es/render/object/ObjectVisualElement.mjs
function isObjectKey(key, object) {
  return key in object;
}
var ObjectVisualElement = class extends VisualElement {
  constructor() {
    super(...arguments);
    this.type = "object";
  }
  readValueFromInstance(instance, key) {
    if (isObjectKey(key, instance)) {
      const value = instance[key];
      if (typeof value === "string" || typeof value === "number") {
        return value;
      }
    }
    return void 0;
  }
  getBaseTargetFromProps() {
    return void 0;
  }
  removeValueFromRenderState(key, renderState) {
    delete renderState.output[key];
  }
  measureInstanceViewportBox() {
    return createBox();
  }
  build(renderState, latestValues) {
    Object.assign(renderState.output, latestValues);
  }
  renderInstance(instance, { output }) {
    Object.assign(instance, output);
  }
  sortInstanceNodePosition() {
    return 0;
  }
};

// node_modules/framer-motion/dist/es/animation/utils/create-visual-element.mjs
function createDOMVisualElement(element) {
  const options = {
    presenceContext: null,
    props: {},
    visualState: {
      renderState: {
        transform: {},
        transformOrigin: {},
        style: {},
        vars: {},
        attrs: {}
      },
      latestValues: {}
    }
  };
  const node = isSVGElement(element) ? new SVGVisualElement(options) : new HTMLVisualElement(options);
  node.mount(element);
  visualElementStore.set(element, node);
}
function createObjectVisualElement(subject) {
  const options = {
    presenceContext: null,
    props: {},
    visualState: {
      renderState: {
        output: {}
      },
      latestValues: {}
    }
  };
  const node = new ObjectVisualElement(options);
  node.mount(subject);
  visualElementStore.set(subject, node);
}

// node_modules/framer-motion/dist/es/animation/animate/subject.mjs
function isSingleValue(subject, keyframes2) {
  return isMotionValue(subject) || typeof subject === "number" || typeof subject === "string" && !isDOMKeyframes(keyframes2);
}
function animateSubject(subject, keyframes2, options, scope) {
  const animations2 = [];
  if (isSingleValue(subject, keyframes2)) {
    animations2.push(animateSingleValue(subject, isDOMKeyframes(keyframes2) ? keyframes2.default || keyframes2 : keyframes2, options ? options.default || options : options));
  } else {
    const subjects = resolveSubjects(subject, keyframes2, scope);
    const numSubjects = subjects.length;
    invariant(Boolean(numSubjects), "No valid elements provided.");
    for (let i = 0; i < numSubjects; i++) {
      const thisSubject = subjects[i];
      const createVisualElement = thisSubject instanceof Element ? createDOMVisualElement : createObjectVisualElement;
      if (!visualElementStore.has(thisSubject)) {
        createVisualElement(thisSubject);
      }
      const visualElement = visualElementStore.get(thisSubject);
      const transition = { ...options };
      if ("delay" in transition && typeof transition.delay === "function") {
        transition.delay = transition.delay(i, numSubjects);
      }
      animations2.push(...animateTarget(visualElement, { ...keyframes2, transition }, {}));
    }
  }
  return animations2;
}

// node_modules/framer-motion/dist/es/animation/animate/sequence.mjs
function animateSequence(sequence, options, scope) {
  const animations2 = [];
  const animationDefinitions = createAnimationsFromSequence(sequence, options, scope, { spring });
  animationDefinitions.forEach(({ keyframes: keyframes2, transition }, subject) => {
    animations2.push(...animateSubject(subject, keyframes2, transition));
  });
  return animations2;
}

// node_modules/framer-motion/dist/es/animation/animate/index.mjs
function isSequence(value) {
  return Array.isArray(value) && value.some(Array.isArray);
}
function createScopedAnimate(scope) {
  function scopedAnimate(subjectOrSequence, optionsOrKeyframes, options) {
    let animations2 = [];
    if (isSequence(subjectOrSequence)) {
      animations2 = animateSequence(subjectOrSequence, optionsOrKeyframes, scope);
    } else {
      animations2 = animateSubject(subjectOrSequence, optionsOrKeyframes, options, scope);
    }
    const animation = new GroupPlaybackControls(animations2);
    if (scope) {
      scope.animations.push(animation);
    }
    return animation;
  }
  return scopedAnimate;
}
var animate = createScopedAnimate();

// node_modules/framer-motion/dist/es/animation/hooks/use-animate.mjs
function useAnimate() {
  const scope = useConstant(() => ({
    current: null,
    // Will be hydrated by React
    animations: []
  }));
  const animate2 = useConstant(() => createScopedAnimate(scope));
  useUnmountEffect(() => {
    scope.animations.forEach((animation) => animation.stop());
  });
  return [scope, animate2];
}

// node_modules/framer-motion/dist/es/animation/animators/waapi/utils/style.mjs
function setCSSVar(element, name, value) {
  element.style.setProperty(`--${name}`, value);
}
function setStyle(element, name, value) {
  element.style[name] = value;
}

// node_modules/framer-motion/dist/es/animation/animators/waapi/utils/supports-partial-keyframes.mjs
var supportsPartialKeyframes = /* @__PURE__ */ memo(() => {
  try {
    document.createElement("div").animate({ opacity: [1] });
  } catch (e) {
    return false;
  }
  return true;
});

// node_modules/framer-motion/dist/es/animation/animators/waapi/NativeAnimation.mjs
var state = /* @__PURE__ */ new WeakMap();
function hydrateKeyframes(valueName, keyframes2, read) {
  for (let i = 0; i < keyframes2.length; i++) {
    if (keyframes2[i] === null) {
      keyframes2[i] = i === 0 ? read() : keyframes2[i - 1];
    }
    if (typeof keyframes2[i] === "number" && browserNumberValueTypes[valueName]) {
      keyframes2[i] = browserNumberValueTypes[valueName].transform(keyframes2[i]);
    }
  }
  if (!supportsPartialKeyframes() && keyframes2.length < 2) {
    keyframes2.unshift(read());
  }
}
var defaultEasing2 = "easeOut";
function getElementAnimationState(element) {
  const animationState = state.get(element) || /* @__PURE__ */ new Map();
  state.set(element, animationState);
  return state.get(element);
}
var NativeAnimation = class extends NativeAnimationControls {
  constructor(element, valueName, valueKeyframes, options) {
    const isCSSVar = valueName.startsWith("--");
    invariant(typeof options.type !== "string", `animateMini doesn't support "type" as a string. Did you mean to import { spring } from "framer-motion"?`);
    const existingAnimation = getElementAnimationState(element).get(valueName);
    existingAnimation && existingAnimation.stop();
    const readInitialKeyframe = () => {
      return valueName.startsWith("--") ? element.style.getPropertyValue(valueName) : window.getComputedStyle(element)[valueName];
    };
    if (!Array.isArray(valueKeyframes)) {
      valueKeyframes = [valueKeyframes];
    }
    hydrateKeyframes(valueName, valueKeyframes, readInitialKeyframe);
    if (isGenerator(options.type)) {
      const generatorOptions = createGeneratorEasing(options, 100, options.type);
      options.ease = supportsLinearEasing() ? generatorOptions.ease : defaultEasing2;
      options.duration = secondsToMilliseconds(generatorOptions.duration);
      options.type = "keyframes";
    } else {
      options.ease = options.ease || defaultEasing2;
    }
    const onFinish = () => {
      this.setValue(element, valueName, getFinalKeyframe(valueKeyframes, options));
      this.cancel();
      this.resolveFinishedPromise();
    };
    const init = () => {
      this.setValue = isCSSVar ? setCSSVar : setStyle;
      this.options = options;
      this.updateFinishedPromise();
      this.removeAnimation = () => {
        const elementState = state.get(element);
        elementState && elementState.delete(valueName);
      };
    };
    if (!supportsWaapi()) {
      super();
      init();
      onFinish();
    } else {
      super(startWaapiAnimation(element, valueName, valueKeyframes, options));
      init();
      if (options.autoplay === false) {
        this.animation.pause();
      }
      this.animation.onfinish = onFinish;
      getElementAnimationState(element).set(valueName, this);
    }
  }
  /**
   * Allows the returned animation to be awaited or promise-chained. Currently
   * resolves when the animation finishes at all but in a future update could/should
   * reject if its cancels.
   */
  then(resolve, reject) {
    return this.currentFinishedPromise.then(resolve, reject);
  }
  updateFinishedPromise() {
    this.currentFinishedPromise = new Promise((resolve) => {
      this.resolveFinishedPromise = resolve;
    });
  }
  play() {
    if (this.state === "finished") {
      this.updateFinishedPromise();
    }
    super.play();
  }
  cancel() {
    this.removeAnimation();
    super.cancel();
  }
};

// node_modules/framer-motion/dist/es/animation/animators/waapi/animate-elements.mjs
function animateElements(elementOrSelector, keyframes2, options, scope) {
  const elements = resolveElements(elementOrSelector, scope);
  const numElements = elements.length;
  invariant(Boolean(numElements), "No valid element provided.");
  const animations2 = [];
  for (let i = 0; i < numElements; i++) {
    const element = elements[i];
    const elementTransition = { ...options };
    if (typeof elementTransition.delay === "function") {
      elementTransition.delay = elementTransition.delay(i, numElements);
    }
    for (const valueName in keyframes2) {
      const valueKeyframes = keyframes2[valueName];
      const valueOptions = {
        ...getValueTransition(elementTransition, valueName)
      };
      valueOptions.duration = valueOptions.duration ? secondsToMilliseconds(valueOptions.duration) : valueOptions.duration;
      valueOptions.delay = secondsToMilliseconds(valueOptions.delay || 0);
      animations2.push(new NativeAnimation(element, valueName, valueKeyframes, valueOptions));
    }
  }
  return animations2;
}

// node_modules/framer-motion/dist/es/animation/animators/waapi/animate-style.mjs
var createScopedWaapiAnimate = (scope) => {
  function scopedAnimate(elementOrSelector, keyframes2, options) {
    return new GroupPlaybackControls(animateElements(elementOrSelector, keyframes2, options, scope));
  }
  return scopedAnimate;
};
var animateMini = /* @__PURE__ */ createScopedWaapiAnimate();

// node_modules/framer-motion/dist/es/animation/hooks/use-animate-style.mjs
function useAnimateMini() {
  const scope = useConstant(() => ({
    current: null,
    // Will be hydrated by React
    animations: []
  }));
  const animate2 = useConstant(() => createScopedWaapiAnimate(scope));
  useUnmountEffect(() => {
    scope.animations.forEach((animation) => animation.stop());
  });
  return [scope, animate2];
}

// node_modules/framer-motion/dist/es/animation/hooks/use-animation.mjs
function useAnimationControls() {
  const controls = useConstant(animationControls);
  useIsomorphicLayoutEffect(controls.mount, []);
  return controls;
}
var useAnimation = useAnimationControls;

// node_modules/framer-motion/dist/es/events/use-dom-event.mjs
var import_react38 = require("react");
function useDomEvent(ref, eventName, handler, options) {
  (0, import_react38.useEffect)(() => {
    const element = ref.current;
    if (handler && element) {
      return addDomEvent(element, eventName, handler, options);
    }
  }, [ref, eventName, handler, options]);
}

// node_modules/framer-motion/dist/es/gestures/drag/use-drag-controls.mjs
var DragControls = class {
  constructor() {
    this.componentControls = /* @__PURE__ */ new Set();
  }
  /**
   * Subscribe a component's internal `VisualElementDragControls` to the user-facing API.
   *
   * @internal
   */
  subscribe(controls) {
    this.componentControls.add(controls);
    return () => this.componentControls.delete(controls);
  }
  /**
   * Start a drag gesture on every `motion` component that has this set of drag controls
   * passed into it via the `dragControls` prop.
   *
   * ```jsx
   * dragControls.start(e, {
   *   snapToCursor: true
   * })
   * ```
   *
   * @param event - PointerEvent
   * @param options - Options
   *
   * @public
   */
  start(event, options) {
    this.componentControls.forEach((controls) => {
      controls.start(event.nativeEvent || event, options);
    });
  }
};
var createDragControls = () => new DragControls();
function useDragControls() {
  return useConstant(createDragControls);
}

// node_modules/framer-motion/dist/es/motion/utils/is-motion-component.mjs
function isMotionComponent(component) {
  return component !== null && typeof component === "object" && motionComponentSymbol in component;
}

// node_modules/framer-motion/dist/es/motion/utils/unwrap-motion-component.mjs
function unwrapMotionComponent(component) {
  if (isMotionComponent(component)) {
    return component[motionComponentSymbol];
  }
  return void 0;
}

// node_modules/framer-motion/dist/es/projection/use-instant-layout-transition.mjs
function useInstantLayoutTransition() {
  return startTransition;
}
function startTransition(callback) {
  if (!rootProjectionNode.current)
    return;
  rootProjectionNode.current.isUpdating = false;
  rootProjectionNode.current.blockUpdate();
  callback && callback();
}

// node_modules/framer-motion/dist/es/projection/use-reset-projection.mjs
var import_react39 = require("react");
function useResetProjection() {
  const reset = (0, import_react39.useCallback)(() => {
    const root = rootProjectionNode.current;
    if (!root)
      return;
    root.resetTree();
  }, []);
  return reset;
}

// node_modules/framer-motion/dist/es/utils/use-cycle.mjs
var import_react40 = require("react");
function useCycle(...items) {
  const index = (0, import_react40.useRef)(0);
  const [item, setItem] = (0, import_react40.useState)(items[index.current]);
  const runCycle = (0, import_react40.useCallback)(
    (next) => {
      index.current = typeof next !== "number" ? wrap(0, items.length, index.current + 1) : next;
      setItem(items[index.current]);
    },
    // The array will change on each call, but by putting items.length at
    // the front of this array, we guarantee the dependency comparison will match up
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items.length, ...items]
  );
  return [item, runCycle];
}

// node_modules/framer-motion/dist/es/utils/use-in-view.mjs
var import_react41 = require("react");

// node_modules/framer-motion/dist/es/render/dom/viewport/index.mjs
var thresholds = {
  some: 0,
  all: 1
};
function inView(elementOrSelector, onStart, { root, margin: rootMargin, amount = "some" } = {}) {
  const elements = resolveElements(elementOrSelector);
  const activeIntersections = /* @__PURE__ */ new WeakMap();
  const onIntersectionChange = (entries) => {
    entries.forEach((entry) => {
      const onEnd = activeIntersections.get(entry.target);
      if (entry.isIntersecting === Boolean(onEnd))
        return;
      if (entry.isIntersecting) {
        const newOnEnd = onStart(entry);
        if (typeof newOnEnd === "function") {
          activeIntersections.set(entry.target, newOnEnd);
        } else {
          observer2.unobserve(entry.target);
        }
      } else if (typeof onEnd === "function") {
        onEnd(entry);
        activeIntersections.delete(entry.target);
      }
    });
  };
  const observer2 = new IntersectionObserver(onIntersectionChange, {
    root,
    rootMargin,
    threshold: typeof amount === "number" ? amount : thresholds[amount]
  });
  elements.forEach((element) => observer2.observe(element));
  return () => observer2.disconnect();
}

// node_modules/framer-motion/dist/es/utils/use-in-view.mjs
function useInView(ref, { root, margin, amount, once = false } = {}) {
  const [isInView, setInView] = (0, import_react41.useState)(false);
  (0, import_react41.useEffect)(() => {
    if (!ref.current || once && isInView)
      return;
    const onEnter = () => {
      setInView(true);
      return once ? void 0 : () => setInView(false);
    };
    const options = {
      root: root && root.current || void 0,
      margin,
      amount
    };
    return inView(ref.current, onEnter, options);
  }, [root, ref, margin, once, amount]);
  return isInView;
}

// node_modules/framer-motion/dist/es/utils/use-instant-transition.mjs
var import_react42 = require("react");
function useInstantTransition() {
  const [forceUpdate, forcedRenderCount] = useForceUpdate();
  const startInstantLayoutTransition = useInstantLayoutTransition();
  const unlockOnFrameRef = (0, import_react42.useRef)(-1);
  (0, import_react42.useEffect)(() => {
    frame.postRender(() => frame.postRender(() => {
      if (forcedRenderCount !== unlockOnFrameRef.current)
        return;
      instantAnimationState.current = false;
    }));
  }, [forcedRenderCount]);
  return (callback) => {
    startInstantLayoutTransition(() => {
      instantAnimationState.current = true;
      forceUpdate();
      callback();
      unlockOnFrameRef.current = forcedRenderCount + 1;
    });
  };
}
function disableInstantTransitions() {
  instantAnimationState.current = false;
}

// node_modules/framer-motion/dist/es/animation/optimized-appear/store-id.mjs
var appearStoreId = (elementId, valueName) => {
  const key = transformProps.has(valueName) ? "transform" : valueName;
  return `${elementId}: ${key}`;
};

// node_modules/framer-motion/dist/es/animation/optimized-appear/store.mjs
var appearAnimationStore = /* @__PURE__ */ new Map();
var appearComplete = /* @__PURE__ */ new Map();

// node_modules/framer-motion/dist/es/animation/optimized-appear/handoff.mjs
function handoffOptimizedAppearAnimation(elementId, valueName, frame2) {
  var _a;
  const storeId = appearStoreId(elementId, valueName);
  const optimisedAnimation = appearAnimationStore.get(storeId);
  if (!optimisedAnimation) {
    return null;
  }
  const { animation, startTime } = optimisedAnimation;
  function cancelAnimation() {
    var _a2;
    (_a2 = window.MotionCancelOptimisedAnimation) === null || _a2 === void 0 ? void 0 : _a2.call(window, elementId, valueName, frame2);
  }
  animation.onfinish = cancelAnimation;
  if (startTime === null || ((_a = window.MotionHandoffIsComplete) === null || _a === void 0 ? void 0 : _a.call(window, elementId))) {
    cancelAnimation();
    return null;
  } else {
    return startTime;
  }
}

// node_modules/framer-motion/dist/es/animation/optimized-appear/start.mjs
var startFrameTime;
var readyAnimation;
var suspendedAnimations = /* @__PURE__ */ new Set();
function resumeSuspendedAnimations() {
  suspendedAnimations.forEach((data) => {
    data.animation.play();
    data.animation.startTime = data.startTime;
  });
  suspendedAnimations.clear();
}
function startOptimizedAppearAnimation(element, name, keyframes2, options, onReady) {
  if (window.MotionIsMounted) {
    return;
  }
  const id4 = element.dataset[optimizedAppearDataId];
  if (!id4)
    return;
  window.MotionHandoffAnimation = handoffOptimizedAppearAnimation;
  const storeId = appearStoreId(id4, name);
  if (!readyAnimation) {
    readyAnimation = startWaapiAnimation(
      element,
      name,
      [keyframes2[0], keyframes2[0]],
      /**
       * 10 secs is basically just a super-safe duration to give Chrome
       * long enough to get the animation ready.
       */
      { duration: 1e4, ease: "linear" }
    );
    appearAnimationStore.set(storeId, {
      animation: readyAnimation,
      startTime: null
    });
    window.MotionHandoffAnimation = handoffOptimizedAppearAnimation;
    window.MotionHasOptimisedAnimation = (elementId, valueName) => {
      if (!elementId)
        return false;
      if (!valueName) {
        return appearComplete.has(elementId);
      }
      const animationId = appearStoreId(elementId, valueName);
      return Boolean(appearAnimationStore.get(animationId));
    };
    window.MotionHandoffMarkAsComplete = (elementId) => {
      if (appearComplete.has(elementId)) {
        appearComplete.set(elementId, true);
      }
    };
    window.MotionHandoffIsComplete = (elementId) => {
      return appearComplete.get(elementId) === true;
    };
    window.MotionCancelOptimisedAnimation = (elementId, valueName, frame2, canResume) => {
      const animationId = appearStoreId(elementId, valueName);
      const data = appearAnimationStore.get(animationId);
      if (!data)
        return;
      if (frame2 && canResume === void 0) {
        frame2.postRender(() => {
          frame2.postRender(() => {
            data.animation.cancel();
          });
        });
      } else {
        data.animation.cancel();
      }
      if (frame2 && canResume) {
        suspendedAnimations.add(data);
        frame2.render(resumeSuspendedAnimations);
      } else {
        appearAnimationStore.delete(animationId);
        if (!appearAnimationStore.size) {
          window.MotionCancelOptimisedAnimation = void 0;
        }
      }
    };
    window.MotionCheckAppearSync = (visualElement, valueName, value) => {
      var _a, _b;
      const appearId = getOptimisedAppearId(visualElement);
      if (!appearId)
        return;
      const valueIsOptimised = (_a = window.MotionHasOptimisedAnimation) === null || _a === void 0 ? void 0 : _a.call(window, appearId, valueName);
      const externalAnimationValue = (_b = visualElement.props.values) === null || _b === void 0 ? void 0 : _b[valueName];
      if (!valueIsOptimised || !externalAnimationValue)
        return;
      const removeSyncCheck = value.on("change", (latestValue) => {
        var _a2;
        if (externalAnimationValue.get() !== latestValue) {
          (_a2 = window.MotionCancelOptimisedAnimation) === null || _a2 === void 0 ? void 0 : _a2.call(window, appearId, valueName);
          removeSyncCheck();
        }
      });
      return removeSyncCheck;
    };
  }
  const startAnimation = () => {
    readyAnimation.cancel();
    const appearAnimation = startWaapiAnimation(element, name, keyframes2, options);
    if (startFrameTime === void 0) {
      startFrameTime = performance.now();
    }
    appearAnimation.startTime = startFrameTime;
    appearAnimationStore.set(storeId, {
      animation: appearAnimation,
      startTime: startFrameTime
    });
    if (onReady)
      onReady(appearAnimation);
  };
  appearComplete.set(id4, false);
  if (readyAnimation.ready) {
    readyAnimation.ready.then(startAnimation).catch(noop);
  } else {
    startAnimation();
  }
}

// node_modules/framer-motion/dist/es/animation/hooks/use-animated-state.mjs
var import_react43 = require("react");
var createObject = () => ({});
var StateVisualElement = class extends VisualElement {
  constructor() {
    super(...arguments);
    this.measureInstanceViewportBox = createBox;
  }
  build() {
  }
  resetTransform() {
  }
  restoreTransform() {
  }
  removeValueFromRenderState() {
  }
  renderInstance() {
  }
  scrapeMotionValuesFromProps() {
    return createObject();
  }
  getBaseTargetFromProps() {
    return void 0;
  }
  readValueFromInstance(_state, key, options) {
    return options.initialState[key] || 0;
  }
  sortInstanceNodePosition() {
    return 0;
  }
};
var useVisualState = makeUseVisualState({
  scrapeMotionValuesFromProps: createObject,
  createRenderState: createObject
});
function useAnimatedState(initialState) {
  const [animationState, setAnimationState] = (0, import_react43.useState)(initialState);
  const visualState = useVisualState({}, false);
  const element = useConstant(() => {
    return new StateVisualElement({
      props: {
        onUpdate: (v) => {
          setAnimationState({ ...v });
        }
      },
      visualState,
      presenceContext: null
    }, { initialState });
  });
  (0, import_react43.useLayoutEffect)(() => {
    element.mount({});
    return () => element.unmount();
  }, [element]);
  const startAnimation = useConstant(() => (animationDefinition) => {
    return animateVisualElement(element, animationDefinition);
  });
  return [animationState, startAnimation];
}

// node_modules/framer-motion/dist/es/components/AnimateSharedLayout.mjs
var import_jsx_runtime9 = require("react/jsx-runtime");
var React3 = __toESM(require("react"), 1);
var id3 = 0;
var AnimateSharedLayout = ({ children }) => {
  React3.useEffect(() => {
    invariant(false, "AnimateSharedLayout is deprecated: https://www.framer.com/docs/guide-upgrade/##shared-layout-animations");
  }, []);
  return (0, import_jsx_runtime9.jsx)(LayoutGroup, { id: useConstant(() => `asl-${id3++}`), children });
};

// node_modules/framer-motion/dist/es/value/use-inverted-scale.mjs
var import_react44 = require("react");
var maxScale = 1e5;
var invertScale = (scale2) => scale2 > 1e-3 ? 1 / scale2 : maxScale;
var hasWarned = false;
function useInvertedScale(scale2) {
  let parentScaleX = useMotionValue(1);
  let parentScaleY = useMotionValue(1);
  const { visualElement } = (0, import_react44.useContext)(MotionContext);
  invariant(!!(scale2 || visualElement), "If no scale values are provided, useInvertedScale must be used within a child of another motion component.");
  warning(hasWarned, "useInvertedScale is deprecated and will be removed in 3.0. Use the layout prop instead.");
  hasWarned = true;
  if (scale2) {
    parentScaleX = scale2.scaleX || parentScaleX;
    parentScaleY = scale2.scaleY || parentScaleY;
  } else if (visualElement) {
    parentScaleX = visualElement.getValue("scaleX", 1);
    parentScaleY = visualElement.getValue("scaleY", 1);
  }
  const scaleX = useTransform(parentScaleX, invertScale);
  const scaleY = useTransform(parentScaleY, invertScale);
  return { scaleX, scaleY };
}

// node_modules/framer-motion/dist/es/components/Reorder/namespace.mjs
var namespace_exports = {};
__export(namespace_exports, {
  Group: () => ReorderGroup,
  Item: () => ReorderItem
});

// node_modules/framer-motion/dist/es/components/Reorder/Group.mjs
var import_jsx_runtime10 = require("react/jsx-runtime");
var import_react46 = require("react");

// node_modules/framer-motion/dist/es/context/ReorderContext.mjs
var import_react45 = require("react");
var ReorderContext = (0, import_react45.createContext)(null);

// node_modules/framer-motion/dist/es/components/Reorder/utils/check-reorder.mjs
function checkReorder(order, value, offset, velocity) {
  if (!velocity)
    return order;
  const index = order.findIndex((item2) => item2.value === value);
  if (index === -1)
    return order;
  const nextOffset = velocity > 0 ? 1 : -1;
  const nextItem = order[index + nextOffset];
  if (!nextItem)
    return order;
  const item = order[index];
  const nextLayout = nextItem.layout;
  const nextItemCenter = mixNumber(nextLayout.min, nextLayout.max, 0.5);
  if (nextOffset === 1 && item.layout.max + offset > nextItemCenter || nextOffset === -1 && item.layout.min + offset < nextItemCenter) {
    return moveItem(order, index, index + nextOffset);
  }
  return order;
}

// node_modules/framer-motion/dist/es/components/Reorder/Group.mjs
function ReorderGroupComponent({ children, as = "ul", axis = "y", onReorder, values, ...props }, externalRef) {
  const Component3 = useConstant(() => motion[as]);
  const order = [];
  const isReordering = (0, import_react46.useRef)(false);
  invariant(Boolean(values), "Reorder.Group must be provided a values prop");
  const context = {
    axis,
    registerItem: (value, layout2) => {
      const idx = order.findIndex((entry) => value === entry.value);
      if (idx !== -1) {
        order[idx].layout = layout2[axis];
      } else {
        order.push({ value, layout: layout2[axis] });
      }
      order.sort(compareMin);
    },
    updateOrder: (item, offset, velocity) => {
      if (isReordering.current)
        return;
      const newOrder = checkReorder(order, item, offset, velocity);
      if (order !== newOrder) {
        isReordering.current = true;
        onReorder(newOrder.map(getValue).filter((value) => values.indexOf(value) !== -1));
      }
    }
  };
  (0, import_react46.useEffect)(() => {
    isReordering.current = false;
  });
  return (0, import_jsx_runtime10.jsx)(Component3, { ...props, ref: externalRef, ignoreStrict: true, children: (0, import_jsx_runtime10.jsx)(ReorderContext.Provider, { value: context, children }) });
}
var ReorderGroup = /* @__PURE__ */ (0, import_react46.forwardRef)(ReorderGroupComponent);
function getValue(item) {
  return item.value;
}
function compareMin(a, b) {
  return a.layout.min - b.layout.min;
}

// node_modules/framer-motion/dist/es/components/Reorder/Item.mjs
var import_jsx_runtime11 = require("react/jsx-runtime");
var import_react47 = require("react");
function useDefaultMotionValue(value, defaultValue = 0) {
  return isMotionValue(value) ? value : useMotionValue(defaultValue);
}
function ReorderItemComponent({ children, style = {}, value, as = "li", onDrag, layout: layout2 = true, ...props }, externalRef) {
  const Component3 = useConstant(() => motion[as]);
  const context = (0, import_react47.useContext)(ReorderContext);
  const point2 = {
    x: useDefaultMotionValue(style.x),
    y: useDefaultMotionValue(style.y)
  };
  const zIndex = useTransform([point2.x, point2.y], ([latestX, latestY]) => latestX || latestY ? 1 : "unset");
  invariant(Boolean(context), "Reorder.Item must be a child of Reorder.Group");
  const { axis, registerItem, updateOrder } = context;
  return (0, import_jsx_runtime11.jsx)(Component3, { drag: axis, ...props, dragSnapToOrigin: true, style: { ...style, x: point2.x, y: point2.y, zIndex }, layout: layout2, onDrag: (event, gesturePoint) => {
    const { velocity } = gesturePoint;
    velocity[axis] && updateOrder(value, point2[axis].get(), velocity[axis]);
    onDrag && onDrag(event, gesturePoint);
  }, onLayoutMeasure: (measured) => registerItem(value, measured), ref: externalRef, ignoreStrict: true, children });
}
var ReorderItem = /* @__PURE__ */ (0, import_react47.forwardRef)(ReorderItemComponent);

// node_modules/framer-motion/dist/es/animation/utils/stagger.mjs
function getOriginIndex(from, total) {
  if (from === "first") {
    return 0;
  } else {
    const lastIndex = total - 1;
    return from === "last" ? lastIndex : lastIndex / 2;
  }
}
function stagger(duration = 0.1, { startDelay = 0, from = 0, ease: ease2 } = {}) {
  return (i, total) => {
    const fromIndex = typeof from === "number" ? from : getOriginIndex(from, total);
    const distance2 = Math.abs(fromIndex - i);
    let delay2 = duration * distance2;
    if (ease2) {
      const maxDelay = total * duration;
      const easingFunction = easingDefinitionToFunction(ease2);
      delay2 = easingFunction(delay2 / maxDelay) * maxDelay;
    }
    return startDelay + delay2;
  };
}

// node_modules/framer-motion/dist/es/frameloop/index-legacy.mjs
var sync = frame;
var cancelSync = stepsOrder.reduce((acc, key) => {
  acc[key] = (process2) => cancelFrame(process2);
  return acc;
}, {});

// node_modules/framer-motion/dist/es/easing/steps.mjs
function steps(numSteps, direction = "end") {
  return (progress2) => {
    progress2 = direction === "end" ? Math.min(progress2, 0.999) : Math.max(progress2, 1e-3);
    const expanded = progress2 * numSteps;
    const rounded = direction === "end" ? Math.floor(expanded) : Math.ceil(expanded);
    return clamp(0, 1, rounded / numSteps);
  };
}

        return module.exports
      })(require)
      return __haxMotion
    }
    // The app imports framer-motion; its exports must not be made until a component renders, because the tests load
    // this factory with a stand-in React that has no motion runtime.
    function haxRequire(name) {
      if (name === 'framer-motion') {
        return new Proxy({ __esModule: true }, {
          get(target, key) {
            if (key === '__esModule') return true
            return motionLib()[key]
          },
        })
      }
      return require(name)
    }
    var __haxModule = { exports: {} }
    ;(function (require, module, exports) {
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// app/fonts.css
var require_fonts = __commonJS({
  "app/fonts.css"(exports, module2) {
    module2.exports = "/* Local webfonts: Newsreader, Public Sans, IBM Plex Mono (SIL Open Font License 1.1). */\n@font-face{font-family:'Newsreader';font-style:italic;font-weight:400;font-display:swap;src:url('/haxjobs/fonts/newsreader-italic-400-latin-ext.woff2') format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF;}\n@font-face{font-family:'Newsreader';font-style:italic;font-weight:400;font-display:swap;src:url('/haxjobs/fonts/newsreader-italic-400-latin.woff2') format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}\n@font-face{font-family:'Newsreader';font-style:normal;font-weight:400;font-display:swap;src:url('/haxjobs/fonts/newsreader-normal-400-latin-ext.woff2') format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF;}\n@font-face{font-family:'Newsreader';font-style:normal;font-weight:400;font-display:swap;src:url('/haxjobs/fonts/newsreader-normal-400-latin.woff2') format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}\n@font-face{font-family:'Newsreader';font-style:normal;font-weight:500;font-display:swap;src:url('/haxjobs/fonts/newsreader-normal-500-latin-ext.woff2') format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF;}\n@font-face{font-family:'Newsreader';font-style:normal;font-weight:500;font-display:swap;src:url('/haxjobs/fonts/newsreader-normal-500-latin.woff2') format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}\n@font-face{font-family:'Newsreader';font-style:normal;font-weight:600;font-display:swap;src:url('/haxjobs/fonts/newsreader-normal-600-latin-ext.woff2') format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF;}\n@font-face{font-family:'Newsreader';font-style:normal;font-weight:600;font-display:swap;src:url('/haxjobs/fonts/newsreader-normal-600-latin.woff2') format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}\n@font-face{font-family:'Public Sans';font-style:italic;font-weight:400;font-display:swap;src:url('/haxjobs/fonts/public-sans-italic-400-latin-ext.woff2') format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF;}\n@font-face{font-family:'Public Sans';font-style:italic;font-weight:400;font-display:swap;src:url('/haxjobs/fonts/public-sans-italic-400-latin.woff2') format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}\n@font-face{font-family:'Public Sans';font-style:normal;font-weight:400;font-display:swap;src:url('/haxjobs/fonts/public-sans-normal-400-latin-ext.woff2') format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF;}\n@font-face{font-family:'Public Sans';font-style:normal;font-weight:400;font-display:swap;src:url('/haxjobs/fonts/public-sans-normal-400-latin.woff2') format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}\n@font-face{font-family:'Public Sans';font-style:normal;font-weight:500;font-display:swap;src:url('/haxjobs/fonts/public-sans-normal-500-latin-ext.woff2') format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF;}\n@font-face{font-family:'Public Sans';font-style:normal;font-weight:500;font-display:swap;src:url('/haxjobs/fonts/public-sans-normal-500-latin.woff2') format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}\n@font-face{font-family:'Public Sans';font-style:normal;font-weight:600;font-display:swap;src:url('/haxjobs/fonts/public-sans-normal-600-latin-ext.woff2') format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF;}\n@font-face{font-family:'Public Sans';font-style:normal;font-weight:600;font-display:swap;src:url('/haxjobs/fonts/public-sans-normal-600-latin.woff2') format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}\n@font-face{font-family:'IBM Plex Mono';font-style:normal;font-weight:400;font-display:swap;src:url('/haxjobs/fonts/ibm-plex-mono-normal-400-latin-ext.woff2') format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF;}\n@font-face{font-family:'IBM Plex Mono';font-style:normal;font-weight:400;font-display:swap;src:url('/haxjobs/fonts/ibm-plex-mono-normal-400-latin.woff2') format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}\n@font-face{font-family:'IBM Plex Mono';font-style:normal;font-weight:500;font-display:swap;src:url('/haxjobs/fonts/ibm-plex-mono-normal-500-latin-ext.woff2') format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF;}\n@font-face{font-family:'IBM Plex Mono';font-style:normal;font-weight:500;font-display:swap;src:url('/haxjobs/fonts/ibm-plex-mono-normal-500-latin.woff2') format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}\n";
  }
});

// app/styles.css
var require_styles = __commonJS({
  "app/styles.css"(exports, module2) {
    module2.exports = `/* The logo's palette: near-black ink, warm off-white paper, one blue accent used sparingly. */
:root {
  --blue: #1c9ce5;
  --blue-soft: rgba(28, 156, 229, 0.1);
  --font: "Public Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --serif: "Newsreader", "Iowan Old Style", Georgia, serif;
  --mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  --r: 12px;
}
[data-theme='light'] {
  --bg: #f6f5f1; --paper: #ffffff; --ink: #111111; --ink-2: #3a3a3a; --ink-3: #74726d; --line: #e4e2dc; --sunk: #efede8;
  --blue-text: #0b6ea8;
  --shadow: 0 1px 2px rgba(17, 17, 17, 0.04), 0 8px 24px rgba(17, 17, 17, 0.06);
}
[data-theme='dark'] {
  --bg: #111111; --paper: #1b1b1b; --ink: #edebe5; --ink-2: #c4c1b9; --ink-3: #8a8780; --line: #2c2c2c; --sunk: #161616;
  --blue-text: #6cc0f0;
  --shadow: 0 1px 2px rgba(0, 0, 0, 0.4), 0 8px 24px rgba(0, 0, 0, 0.35);
}
* { box-sizing: border-box; }
html, body, #root { height: 100%; margin: 0; }
body { font-family: var(--font); background: var(--bg); color: var(--ink); font-size: 15px; line-height: 1.5; -webkit-font-smoothing: antialiased; }
button { font: inherit; color: inherit; cursor: pointer; }
.app { min-height: 100%; background: var(--bg); color: var(--ink); }

/* Shared pieces */
.btn { border: 1px solid var(--line); background: var(--paper); border-radius: 999px; padding: 8px 16px; font-weight: 500; transition: border-color .15s, background .15s; }
.btn:hover { border-color: var(--ink-3); }
.btn.primary { background: var(--blue); border-color: var(--blue); color: #0b0b0b; font-weight: 600; }
.btn.primary:hover { filter: brightness(1.05); }
.btn.quiet { border-color: transparent; background: transparent; color: var(--ink-2); }
.btn.quiet:hover { background: var(--sunk); }
.btn.small { padding: 5px 12px; font-size: 13px; }
.muted { color: var(--ink-3); }
.label { font-size: 12px; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-3); font-weight: 600; }
.card { background: var(--paper); border: 1px solid var(--line); border-radius: var(--r); }
.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--blue); display: inline-block; }
.link { color: var(--blue-text); background: none; border: 0; padding: 0; }
.link:hover { text-decoration: underline; }
.row { display: flex; align-items: center; gap: 12px; }
.grow { flex: 1; min-width: 0; }
.ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* The switcher for the owner: which layout, which theme */
.switcher { position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%); z-index: 50; display: flex; gap: 4px; padding: 4px;
  background: var(--paper); border: 1px solid var(--line); border-radius: 999px; box-shadow: var(--shadow); font-size: 13px; }
.switcher button { border: 0; background: transparent; padding: 6px 14px; border-radius: 999px; color: var(--ink-2); }
.switcher button.on { background: var(--ink); color: var(--bg); }
.switcher .sep { width: 1px; background: var(--line); margin: 4px 2px; }

/* Slide-over sheet */
.scrim { position: fixed; inset: 0; background: rgba(0, 0, 0, .25); z-index: 30; animation: fade .15s; }
.sheet { position: fixed; top: 0; right: 0; bottom: 0; width: min(720px, 92vw); background: var(--paper); z-index: 31; box-shadow: var(--shadow);
  display: flex; flex-direction: column; animation: slide .2s ease-out; border-left: 1px solid var(--line); }
.sheet-head { padding: 20px 28px 12px; border-bottom: 1px solid var(--line); }
.sheet-body { padding: 20px 28px 80px; overflow: auto; flex: 1; }
@keyframes slide { from { transform: translateX(24px); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes rise { from { transform: translateY(6px); opacity: 0; } to { transform: none; opacity: 1; } }

.tabs { display: flex; gap: 4px; margin-top: 12px; }
.tabs button { border: 0; background: none; padding: 6px 12px; border-radius: 8px; color: var(--ink-3); font-weight: 500; }
.tabs button.on { color: var(--ink); background: var(--sunk); }

/* Facts and sources */
.fact { display: grid; grid-template-columns: 180px 1fr; gap: 16px; padding: 12px 0; border-top: 1px solid var(--line); }
.fact:first-child { border-top: 0; }
.fact .k { color: var(--ink-3); font-size: 14px; }
.fact .v { color: var(--ink); }
.src { font-size: 12px; color: var(--ink-3); display: inline-flex; align-items: center; gap: 6px; margin-top: 2px; }
.src i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; border: 1.5px solid var(--ink-3); }
.src.said i { background: var(--ink-3); }
.src.doc i { background: var(--ink-3); border-radius: 50%; }
.src.worked i { background: transparent; }
.src.guess i { border-style: dashed; }
.history { opacity: .55; }

/* Tell Hax on a selection */
.tellpop { position: fixed; z-index: 60; transform: translate(-50%, -110%); animation: rise .12s; }
.tellbox { position: fixed; z-index: 61; width: 380px; padding: 16px; animation: rise .15s; box-shadow: var(--shadow); }
.quote { border-left: 2px solid var(--blue); padding: 2px 10px; color: var(--ink-2); font-size: 14px; margin: 0 0 12px; }
.input { width: 100%; border: 1px solid var(--line); background: var(--bg); color: var(--ink); border-radius: 10px; padding: 10px 12px; font: inherit; outline: none; }
.input:focus { border-color: var(--blue); }
.change { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 10px 0 12px; font-size: 14px; }
.change div { padding: 10px; border-radius: 8px; background: var(--sunk); }
.change .after { background: var(--blue-soft); }
`;
  }
});

// app/hax.css
var require_hax = __commonJS({
  "app/hax.css"(exports, module2) {
    module2.exports = `/* The thread layout: a foldable sidebar of threads, one narrow column, the composer at the bottom. */
.hx-shell { display: flex; height: 100vh; background: var(--bg); color: var(--ink); overflow: hidden; }
.hx-side { flex: none; overflow: hidden; border-right: 1px solid var(--line); background: var(--sunk); }
.hx-shell.folded .hx-side { border-right: 0; }
.hx-side-in { width: 268px; height: 100%; display: flex; flex-direction: column; padding: 14px 10px; gap: 1px; overflow-y: auto; }
.hx-side-new { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 8px; color: var(--ink); text-decoration: none; font-weight: 500; margin-bottom: 10px; }
.hx-side-new:hover { background: var(--line); }
.hx-side-item { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-radius: 8px; color: var(--ink-2); text-decoration: none; font-size: 14px; min-width: 0; }
.hx-side-item:hover { background: var(--line); }
.hx-side-item.active { background: var(--line); color: var(--ink); }
.hx-side-label { font-size: 12px; color: var(--ink-3); padding: 16px 10px 6px; }
.hx-side-me { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 8px; color: var(--ink); text-decoration: none; }
.hx-side-me:hover, .hx-side-me.active { background: var(--line); }
.hx-avatar { width: 26px; height: 26px; border-radius: 50%; background: var(--blue); color: #0b0b0b; display: grid; place-items: center; font-size: 13px; font-weight: 600; }

.hx-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.hx-top { display: flex; align-items: center; gap: 10px; padding: 10px 16px; height: 52px; flex: none; }
.hx-top-title { font-size: 14px; color: var(--ink-2); }
.hx-top-label { font-size: 11px; letter-spacing: .02em; color: var(--ink-3); border: 1px solid var(--line); border-radius: 999px; padding: 2px 9px; white-space: nowrap; }
.hx-icon-btn { border: 0; background: none; color: var(--ink-3); width: 32px; height: 32px; border-radius: 8px; display: grid; place-items: center; }
.hx-icon-btn:hover { background: var(--sunk); color: var(--ink); }
.hx-page { flex: 1; min-height: 0; display: flex; flex-direction: column; }

.hx-thread { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.hx-thread .hx-col { flex: 1; overflow-y: auto; padding: 24px max(24px, calc((100% - 680px) / 2)) 40px; }
.hx-col { width: 100%; }
.hx-say { font-size: 17px; margin: 8px 0 18px; }
.hx-time { font-size: 12px; color: var(--ink-3); margin: 26px 0 8px; }
.hx-you { text-align: right; margin: 18px 0; }
.hx-you span { display: inline-block; background: var(--paper); border: 1px solid var(--line); padding: 10px 14px; border-radius: 14px; max-width: 80%; text-align: left; }

.hx-action { border-radius: 10px; }
.hx-action-head { width: 100%; display: flex; align-items: center; gap: 10px; border: 0; background: none; padding: 8px 10px; margin: 0 -10px; border-radius: 10px; text-align: left; color: var(--ink-2); font-size: 14px; }
.hx-action-head:hover { background: var(--sunk); color: var(--ink); }
.hx-action.open .hx-action-head { color: var(--ink); }
.hx-chev { display: inline-flex; color: var(--ink-3); }
.hx-action-body { margin: 2px 0 10px 28px; padding: 10px 14px; border-left: 1px solid var(--line); font-size: 14px; }
.hx-action-body p { margin: 0; color: var(--ink-2); }
.hx-field { display: flex; justify-content: space-between; padding: 4px 0; color: var(--ink-2); }
.hx-field span:first-child { color: var(--ink-3); }
.hx-listrow { display: flex; gap: 12px; width: 100%; border: 0; background: none; padding: 5px 0; text-align: left; color: var(--ink); }
.hx-listrow:hover span:first-child { color: var(--blue-text); }

.hx-live { display: grid; grid-template-columns: auto auto 1fr; grid-template-rows: auto auto; align-items: center; gap: 4px 10px; padding: 12px 14px; margin: 6px -4px; border-radius: 12px; background: var(--paper); border: 1px solid var(--line); font-size: 14px; }
.hx-live-title { font-weight: 500; }
.hx-live-step { color: var(--ink-3); position: relative; overflow: hidden; height: 21px; }
.hx-live-step span { position: absolute; left: 0; white-space: nowrap; }
.hx-live-bar { grid-column: 1 / -1; height: 2px; background: var(--line); border-radius: 2px; overflow: hidden; }
.hx-live-bar span { display: block; height: 100%; background: var(--blue); }
.hx-pulse { width: 8px; height: 8px; border-radius: 50%; background: var(--blue); animation: pulse 1.4s ease-in-out infinite; }
@keyframes pulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(28, 156, 229, .45); } 50% { box-shadow: 0 0 0 6px rgba(28, 156, 229, 0); } }

.hx-card { background: var(--paper); border: 1px solid var(--line); border-radius: 14px; padding: 16px 18px; margin: 10px 0; }
.hx-card-title { display: flex; flex-direction: column; border: 0; background: none; padding: 0; text-align: left; font-size: 17px; font-weight: 600; color: var(--ink); }
.hx-card-title .muted { font-size: 14px; font-weight: 400; }
.hx-card-title:not(:disabled):hover span:first-child { color: var(--blue-text); }
.hx-receipt { display: flex; align-items: center; gap: 10px; padding: 8px 10px; margin: 6px -10px; font-size: 14px; color: var(--ink-2); border-radius: 10px; }
.hx-receipt svg { color: var(--blue); }
.hx-card-error { margin: 10px 0 0; font-size: 13px; color: var(--bad, #c0392b); }

.hx-composer { flex: none; display: flex; align-items: center; gap: 8px; margin: 0 max(16px, calc((100% - 700px) / 2)) 18px; padding: 8px 8px 8px 18px; border: 1px solid var(--line); border-radius: 18px; background: var(--paper); box-shadow: var(--shadow); }
.hx-composer input { flex: 1; border: 0; background: none; color: var(--ink); font: inherit; outline: none; padding: 8px 0; }
.hx-send { width: 34px; height: 34px; border-radius: 10px; border: 0; background: var(--ink); color: var(--bg); display: grid; place-items: center; }
.hx-send:disabled { background: var(--line); color: var(--ink-3); cursor: default; }

/* The profile, as a page shaped like a settings window */
.hx-you-frame { flex: 1; min-height: 0; display: grid; grid-template-columns: 240px 1fr; max-width: 980px; width: 100%; margin: 8px auto 24px; border: 1px solid var(--line); border-radius: 16px; background: var(--paper); overflow: hidden; }
.hx-you-nav { display: flex; flex-direction: column; gap: 1px; padding: 14px 10px; border-right: 1px solid var(--line); overflow-y: auto; }
.hx-you-search { margin: 6px 0 10px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); border-radius: 8px; padding: 7px 10px; font: inherit; font-size: 14px; outline: none; }
.hx-you-search:focus { border-color: var(--blue); }
.hx-you-link { padding: 7px 10px; border-radius: 8px; color: var(--ink-2); text-decoration: none; font-size: 14px; }
.hx-you-link:hover { background: var(--sunk); }
.hx-you-link.active, .hx-you-link.on { background: var(--sunk); color: var(--ink); }
.hx-you-sep { height: 1px; background: var(--line); margin: 10px 6px; }
.hx-you-body { padding: 26px 32px; overflow-y: auto; }
.hx-you-h { font-size: 17px; font-weight: 600; margin: 0 0 16px; }
.hx-you-sub { font-size: 15px; font-weight: 600; margin: 28px 0 6px; }
.hx-read { font-family: var(--serif); font-size: 20px; line-height: 1.45; margin: 0 0 24px; }
.hx-rows { display: flex; flex-direction: column; }
.hx-row { display: flex; align-items: center; gap: 16px; padding: 14px 0; border-top: 1px solid var(--line); font-size: 14px; min-height: 52px; }
.hx-row:first-child { border-top: 0; }
.hx-row-k { width: 190px; flex: none; color: var(--ink-3); }
.hx-row-v { flex: 1; min-width: 0; }
.hx-row-edit-btn { border: 0; background: none; color: var(--ink-3); font-size: 13px; opacity: 0; transition: opacity .12s; }
.hx-row:hover .hx-row-edit-btn, .hx-row-edit-btn:focus { opacity: 1; color: var(--blue-text); }
.hx-row-edit { flex: 1; display: flex; gap: 6px; }
.hx-row-edit input { flex: 1; border: 1px solid var(--blue); background: var(--bg); color: var(--ink); border-radius: 8px; padding: 6px 10px; font: inherit; outline: none; }
.hx-saved { display: inline-flex; align-items: center; gap: 4px; color: var(--blue-text); font-size: 13px; }
.hx-seg { display: flex; gap: 2px; background: var(--sunk); padding: 3px; border-radius: 9px; }
.hx-seg button { border: 0; background: none; color: var(--ink-3); width: 32px; height: 28px; border-radius: 7px; display: grid; place-items: center; }
.hx-seg button.on { background: var(--paper); color: var(--ink); box-shadow: var(--shadow); }
.hx-toggle { width: 40px; height: 24px; border-radius: 12px; border: 0; background: var(--line); padding: 3px; display: flex; justify-content: flex-start; }
.hx-toggle.on { background: var(--blue); justify-content: flex-end; }
.hx-toggle span { width: 18px; height: 18px; border-radius: 50%; background: #fff; display: block; }

@media (prefers-reduced-motion: reduce) { .hx-pulse { animation: none; } }

/* Sidebar groups */
.hx-side-in { gap: 0; }
.hx-side-today { display: flex; align-items: center; gap: 8px; padding: 9px 10px; border-radius: 8px; color: var(--ink); text-decoration: none; font-weight: 600; font-size: 15px; }
.hx-side-today:hover, .hx-side-today.active { background: var(--line); }
.hx-badge { background: var(--blue); color: #0b0b0b; font-size: 12px; font-weight: 600; min-width: 20px; height: 20px; border-radius: 10px; display: grid; place-items: center; padding: 0 6px; }
.hx-side-tracks { margin: 10px 2px 6px; }
.hx-side-tracks button { flex: 1; width: auto; font-size: 12.5px; position: relative; }
.hx-side-tracks button.on { background: none; box-shadow: none; }
.hx-seg-pill { position: absolute; inset: 0; background: var(--paper); border-radius: 7px; box-shadow: var(--shadow); }
.hx-side-scroll { flex: 1; overflow-y: auto; margin: 0 -4px; padding: 0 4px; }
.hx-side-group { margin-top: 10px; }
.hx-side-head { width: 100%; display: flex; align-items: center; gap: 6px; border: 0; background: none; padding: 6px 8px; font-size: 12.5px; font-weight: 600; color: var(--ink-3); border-radius: 6px; }
.hx-side-head:hover { color: var(--ink); }
.hx-blue { color: var(--blue-text); }
.hx-side-count { font-size: 12px; color: var(--ink-3); font-weight: 500; font-variant-numeric: tabular-nums; }
.hx-side-thread { display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 9px; color: var(--ink); text-decoration: none; min-width: 0; }
.hx-side-thread:hover { background: var(--line); }
.hx-side-thread.active { background: var(--line); }
.hx-tile { width: 28px; height: 28px; flex: none; border-radius: 7px; background: var(--paper); border: 1px solid var(--line); display: grid; place-items: center; font-size: 12.5px; font-weight: 600; color: var(--ink-2); }
.hx-side-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.hx-side-line { display: flex; gap: 8px; align-items: baseline; font-size: 14px; min-width: 0; }
.hx-side-meta { font-size: 12px; color: var(--ink-3); flex: none; }
.hx-side-sub { font-size: 12.5px; color: var(--ink-3); }
.hx-side-more { border: 0; background: none; color: var(--ink-3); font-size: 12.5px; padding: 4px 10px 4px 48px; }
.hx-side-more:hover { color: var(--ink); }
.hx-side-shelf { margin: 14px 0 8px; padding-top: 10px; border-top: 1px solid var(--line); }
.hx-side-shelf-item { width: 100%; display: flex; border: 0; background: none; padding: 7px 10px; border-radius: 8px; font-size: 14px; color: var(--ink-2); }
.hx-side-shelf-item:hover { background: var(--line); }
.ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hx-side-head, .hx-side-shelf-item, .hx-side-more { text-align: left; }
.hx-side-line.ellipsis { display: block; }
.hx-side-sub { align-items: baseline; }

/* Whole lists */
.hx-list { flex: 1; overflow-y: auto; padding: 18px max(24px, calc((100% - 720px) / 2)) 80px; position: relative; }
.hx-list-head { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
.hx-list-head h1 { font-size: 20px; font-weight: 600; margin: 0; }
.hx-list-row { display: flex; align-items: center; gap: 10px; border-radius: 10px; overflow: hidden; }
.hx-list-row:hover { background: var(--sunk); }
.hx-list-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; border: 0; background: none; padding: 9px 10px; text-align: left; color: var(--ink); }
.hx-list-row .btn { margin-right: 8px; opacity: 0; transition: opacity .12s; }
.hx-list-row:hover .btn, .hx-list-row .btn:focus { opacity: 1; }
.hx-toast { position: sticky; bottom: 0; display: flex; gap: 12px; align-items: center; margin-top: 16px; padding: 12px 16px; border-radius: 12px; background: var(--ink); color: var(--bg); font-size: 14px; }
.hx-toast .link { color: var(--blue); }
a.hx-side-more, a.hx-side-shelf-item { display: flex; text-decoration: none; }
.hx-side-shelf-item.active { background: var(--line); color: var(--ink); }
.hx-stats { display: flex; gap: 22px; color: var(--ink-3); font-size: 14px; margin: 4px 0 6px; }
.hx-stats b { color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; }
button.hx-list-row { width: 100%; }
.hx-tabs { display: flex; flex-wrap: wrap; gap: 4px; margin: 10px 0 6px; }
.hx-tab { position: relative; border: 0; background: none; padding: 7px 12px; border-radius: 999px; font-size: 13.5px; color: var(--ink-2); }
.hx-tab:hover { color: var(--ink); }
.hx-tab.on { color: var(--ink); }
.hx-tab.shelf:first-of-type, .hx-tab.shelf { color: var(--ink-3); }
.hx-tab.shelf.on { color: var(--ink); }
.hx-tab-pill { position: absolute; inset: 0; border-radius: 999px; background: var(--paper); border: 1px solid var(--line); }
.hx-side-item svg { color: var(--ink-3); }

/* You, shaped like a settings window (Plan 029 C.1) */
.st-frame { flex: 1; min-height: 0; display: grid; grid-template-columns: 250px 1fr; max-width: 1040px; width: calc(100% - 32px); margin: 4px auto 20px; border: 1px solid var(--line); border-radius: 16px; background: var(--paper); overflow: hidden; box-shadow: var(--shadow); }
.st-nav { display: flex; flex-direction: column; padding: 14px 12px; border-right: 1px solid var(--line); overflow-y: auto; background: var(--sunk); }
.st-search { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 9px; background: var(--paper); border: 1px solid var(--line); color: var(--ink-3); margin-bottom: 8px; }
.st-search:focus-within { border-color: var(--blue); }
.st-search input { flex: 1; border: 0; background: none; outline: none; color: var(--ink); font: inherit; font-size: 14px; }
.st-group { display: flex; flex-direction: column; gap: 1px; padding: 8px 0; border-bottom: 1px solid var(--line); }
.st-group:last-of-type { border-bottom: 0; }
.st-item { position: relative; display: block; padding: 8px 10px; border-radius: 9px; color: var(--ink-2); text-decoration: none; font-size: 14.5px; }
.st-item:hover { color: var(--ink); }
.st-item.on { color: var(--ink); }
.st-item-in { position: relative; display: flex; align-items: center; gap: 12px; }
.st-item-in svg { color: var(--ink-3); }
.st-item.on .st-item-in svg { color: var(--ink); }
.st-pill { position: absolute; inset: 0; border-radius: 9px; background: var(--line); }
.st-body { display: flex; flex-direction: column; min-height: 0; }
.st-head { display: flex; align-items: center; justify-content: space-between; padding: 14px 18px 0 32px; font-size: 13px; color: var(--ink-3); }
.st-content { flex: 1; overflow-y: auto; padding: 4px 32px 40px; }
.st-h { font-size: 17px; font-weight: 600; margin: 26px 0 6px; }
.st-content > .st-h:first-child, .st-content > div:first-child > .st-h { margin-top: 8px; }
.st-intro { color: var(--ink-3); font-size: 14px; margin: 8px 0 8px; }
.st-read { font-family: var(--serif); font-size: 21px; line-height: 1.45; margin: 10px 0 6px; }
.st-row { display: flex; align-items: center; gap: 20px; padding: 16px 0; border-bottom: 1px solid var(--line); }
.st-row-text { flex: 1; min-width: 0; text-align: left; }
.st-row-title { font-size: 15px; color: var(--ink); }
.st-row-note { font-size: 13.5px; color: var(--ink-3); margin-top: 3px; }
.st-row-ctl { display: flex; align-items: center; gap: 10px; flex: none; }
.st-value { font-size: 14px; color: var(--ink-2); max-width: 320px; text-align: right; }
.st-ask { border: 0; background: none; font-size: 13px; color: var(--blue-text); opacity: 0; transition: opacity .15s; }
.st-row:hover .st-ask, .st-ask:focus { opacity: 1; }
.st-asked { font-size: 13px; color: var(--blue-text); margin-top: 6px; overflow: hidden; }
.st-btn { border: 1px solid var(--line); background: var(--sunk); color: var(--ink); border-radius: 9px; padding: 6px 14px; font-size: 13.5px; text-decoration: none; transition: border-color .15s, background .15s; }
.st-btn:hover { border-color: var(--ink-3); }
.st-btn.primary { background: var(--blue); border-color: var(--blue); color: #0b0b0b; font-weight: 600; }
.st-btn.quiet { background: none; border-color: transparent; color: var(--ink-3); }
.st-tick { color: var(--blue); display: inline-flex; }
.st-edit { display: flex; gap: 6px; }
.st-edit input { width: 240px; border: 1px solid var(--blue); background: var(--bg); color: var(--ink); border-radius: 9px; padding: 6px 10px; font: inherit; font-size: 14px; outline: none; }
.st-toggle { width: 42px; height: 24px; flex: none; border-radius: 12px; border: 0; background: var(--line); padding: 3px; display: flex; justify-content: flex-start; transition: background .2s; }
.st-toggle.on { background: var(--blue); justify-content: flex-end; }
.st-toggle span { width: 18px; height: 18px; border-radius: 50%; background: #fff; display: block; box-shadow: 0 1px 2px rgba(0,0,0,.25); }
.st-seg { display: flex; gap: 2px; background: var(--sunk); border: 1px solid var(--line); padding: 3px; border-radius: 10px; }
.st-seg button { position: relative; border: 0; background: none; padding: 5px 12px; border-radius: 7px; font-size: 13px; color: var(--ink-3); white-space: nowrap; }
.st-seg button.on { color: var(--ink); }
.st-seg-pill { position: absolute; inset: 0; border-radius: 7px; background: var(--paper); box-shadow: var(--shadow); border: 1px solid var(--line); }
.st-open { border-bottom: 1px solid var(--line); }
.st-open-head { width: 100%; display: flex; align-items: center; gap: 14px; border: 0; background: none; padding: 16px 0; color: inherit; }
.st-open-head:hover .st-row-title { color: var(--blue-text); }
.st-meta { font-size: 13px; color: var(--ink-3); }
.st-open-body { padding: 0 0 18px; }
.st-para { margin: 0 0 12px; font-size: 14px; color: var(--ink-2); line-height: 1.55; max-width: 620px; }
.st-mini { display: flex; gap: 16px; font-size: 13.5px; padding: 3px 0; }
.st-mini span:first-child { width: 60px; color: var(--ink-3); }
.st-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; margin: 6px 0 4px; }
.st-card { border: 1px solid var(--line); border-radius: 12px; padding: 14px; background: var(--sunk); }
.st-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0 4px; }
.st-chip { border: 1px solid var(--line); background: var(--sunk); border-radius: 999px; padding: 5px 12px; font-size: 13.5px; color: var(--ink-2); }
.st-chip.add { background: none; border-style: dashed; color: var(--ink-3); }
.st-chip.add:hover { color: var(--ink); border-color: var(--ink-3); }
.st-row { flex-wrap: wrap; row-gap: 10px; }
.st-row-text { min-width: 220px; }
.st-row-ctl { margin-left: auto; flex-wrap: wrap; justify-content: flex-end; }
@media (max-width: 1100px) { .st-frame { grid-template-columns: 210px 1fr; } .st-content { padding: 4px 22px 40px; } .st-head { padding-left: 22px; } }

/* Plan 016: onboarding */
.ob2 { position: fixed; inset: 0; background: var(--bg); color: var(--ink); display: flex; flex-direction: column; }
.ob2-bar { height: 3px; background: var(--line); }
.ob2-bar span { display: block; height: 100%; background: var(--accent, var(--blue)); }
.ob2-top { display: flex; align-items: center; padding: 12px 18px; }
.ob2-skip { border: 0; background: none; color: var(--ink-3); font-size: 13.5px; }
.ob2-skip:hover { color: var(--ink); }
.ob2-stage { flex: 1; overflow-y: auto; overflow-x: hidden; display: flex; flex-direction: column; align-items: center; padding: 10px 20px 60px; }
.ob2-mark { margin: 18px 0 18px; }
.ob2-card { width: 100%; max-width: 560px; display: flex; flex-direction: column; gap: 14px; }
.ob2-card h1 { font-size: 26px; font-weight: 600; letter-spacing: -0.015em; margin: 0; line-height: 1.25; }
.ob2-lead { color: var(--ink-2); font-size: 16px; margin: 0; line-height: 1.5; }
.ob2-why { color: var(--ink-3); font-size: 14px; margin: -4px 0 0; }
.ob2-kicker { color: var(--blue-text); font-size: 13px; margin: 0; }
.ob2-q { margin: 6px 0 -4px; font-size: 15px; }
.ob2-cards { display: flex; flex-direction: column; gap: 8px; }
.ob2-pick { display: flex; flex-direction: column; gap: 2px; text-align: left; border: 1px solid var(--line); background: var(--paper); border-radius: 14px; padding: 14px 16px; color: var(--ink); font-size: 15.5px; transition: border-color .15s; }
.ob2-pick small { color: var(--ink-3); font-size: 13px; }
.ob2-pick:hover { border-color: var(--ink-3); }
.ob2-pick.on { border-color: var(--accent, var(--blue)); box-shadow: 0 0 0 1px var(--accent, var(--blue)); }
.ob2-chips { display: flex; gap: 8px; flex-wrap: wrap; }
.ob2-chip { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--line); background: var(--paper); border-radius: 999px; padding: 9px 16px; font-size: 14.5px; color: var(--ink-2); }
.ob2-chip:hover { border-color: var(--ink-3); color: var(--ink); }
.ob2-chip.on { background: var(--accent, var(--blue)); border-color: var(--accent, var(--blue)); color: #0b0b0b; font-weight: 500; }
.ob2-chip.ghost { border-style: dashed; color: var(--ink-3); background: none; }
.ob2-input { border: 1px solid var(--line); background: var(--paper); color: var(--ink); border-radius: 12px; padding: 13px 16px; font: inherit; font-size: 16px; outline: none; transition: border-color .15s; }
.ob2-input:focus { border-color: var(--accent, var(--blue)); }
.ob2-next { align-self: flex-start; margin-top: 6px; border: 0; background: var(--ink); color: var(--bg); border-radius: 12px; padding: 12px 22px; font-size: 15px; font-weight: 600; }
.ob2-next:disabled { background: var(--line); color: var(--ink-3); cursor: default; }
.ob2-rows { display: flex; flex-direction: column; }
.ob2-row { display: flex; align-items: center; gap: 12px; padding: 13px 0; border-bottom: 1px solid var(--line); font-size: 15px; }
.ob2-row svg { color: var(--accent, var(--blue)); }
.ob2-reading { margin: 0; font-size: 15px; }
.ob2-read { margin: 0; display: flex; align-items: center; gap: 8px; color: var(--ink-2); }
.ob2-read svg { color: var(--accent, var(--blue)); }
.ob2-steps p { margin: 8px 0; color: var(--ink-2); }
.ob2-receipt { margin: 6px 0 0; color: var(--ink-2); font-size: 14px; text-align: center; }
.dk { position: relative; height: 300px; margin: 14px 0 4px; }
.dk-card { position: absolute; inset: 0 0 auto 0; min-height: 240px; background: var(--paper); border: 1px solid var(--line); border-radius: 20px; padding: 22px 22px 18px; box-shadow: var(--shadow); cursor: grab; touch-action: pan-y; user-select: none; display: flex; flex-direction: column; gap: 4px; }
.dk-card:active { cursor: grabbing; }
.dk-line { font-size: 12.5px; color: var(--blue-text); }
.dk-co { font-size: 22px; font-weight: 600; letter-spacing: -0.01em; }
.dk-role { font-size: 15px; color: var(--ink-2); }
.dk-peek { overflow: hidden; margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--line); }
.dk-btns { margin-top: auto; padding-top: 18px; display: flex; gap: 8px; justify-content: flex-end; }
.dk-tag { position: absolute; top: 16px; padding: 4px 10px; border-radius: 8px; font-size: 13px; font-weight: 700; letter-spacing: .02em; pointer-events: none; }
.dk-tag.yes { right: 16px; color: var(--accent, var(--blue)); border: 2px solid var(--accent, var(--blue)); }
.dk-tag.no { left: 16px; color: var(--ink-3); border: 2px solid var(--ink-3); }
.dk-tag.never { left: 50%; transform: translateX(-50%); color: var(--ink-3); border: 2px dashed var(--ink-3); }
.dk-slot { position: absolute; inset: 0 0 auto 0; }
.dk-slot .dk-card { position: relative; inset: auto; }

/* HaxJobs message surface (Plan 030): Markdown, code, work details and the mini MD composer. */
.hx-say .hx-md-p { margin: 0 0 14px; line-height: 1.65; }
.hx-say .hx-md-p:last-child, .hx-say .hx-md-list:last-child, .hx-say .hx-code:last-child { margin-bottom: 0; }
.hx-md-heading { font-size: 16px; font-weight: 600; line-height: 1.35; margin: 18px 0 8px; }
.hx-md-list { margin: 0 0 14px; padding-left: 22px; line-height: 1.6; }
.hx-md-list li { margin: 3px 0; }
.hx-md-list li::marker { color: var(--ink-3); }
.hx-md-quote { margin: 10px 0 14px; padding: 2px 0 2px 14px; border-left: 2px solid var(--line); color: var(--ink-2); }
.hx-md-rule { border: 0; border-top: 1px solid var(--line); margin: 18px 0; }
.hx-md-code { font-family: var(--mono, 'IBM Plex Mono', monospace); font-size: .88em; padding: 1px 5px; border-radius: 5px; background: var(--sunk); border: 1px solid var(--line); }
.hx-say a { color: var(--blue-text); text-decoration: underline; text-underline-offset: 2px; }
.hx-md strong { font-weight: 600; color: var(--ink); }

.hx-code { margin: 12px 0 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--sunk); overflow: hidden; }
.hx-code-head { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-bottom: 1px solid var(--line); background: var(--paper); }
.hx-code-lang { font-family: var(--mono, 'IBM Plex Mono', monospace); font-size: 11.5px; color: var(--ink-3); text-transform: lowercase; }
.hx-code-meta { color: var(--ink-3); }
.hx-code-btn { border: 0; background: none; color: var(--ink-3); font: inherit; font-size: 12px; padding: 3px 6px; border-radius: 6px; }
.hx-code-btn:hover { color: var(--ink); background: var(--line); }
.hx-code pre { margin: 0; padding: 12px 14px; overflow-x: auto; font-family: var(--mono, 'IBM Plex Mono', monospace); font-size: 12.5px; line-height: 1.55; color: var(--ink); }
.hx-code.wrap pre { white-space: pre-wrap; overflow-wrap: anywhere; }
.hx-code pre code { font: inherit; }

.hx-toolrow { border-bottom: 1px solid var(--line); }
.hx-toolrow:last-child { border-bottom: 0; }
.hx-tool-chev { display: inline-flex; color: var(--ink-3); transition: transform .16s; }
.hx-tool-chev.open { transform: rotate(90deg); }
.hx-tool-detail { margin: 0 10px 10px; padding: 10px; max-height: 260px; overflow: auto; border: 1px solid var(--line); border-radius: 8px; background: var(--bg); color: var(--ink-2); font-family: var(--mono, 'IBM Plex Mono', monospace); font-size: 12px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }

.hx-composer-md { display: block; padding: 10px 12px 8px; }
.hx-md-toolbar { display: flex; align-items: center; gap: 2px; padding-bottom: 6px; border-bottom: 1px solid var(--line); margin-bottom: 6px; }
.hx-md-btn { border: 0; background: none; color: var(--ink-3); font: inherit; font-size: 12px; min-width: 26px; height: 26px; padding: 0 7px; border-radius: 6px; }
.hx-md-btn:hover { color: var(--ink); background: var(--sunk); }
.hx-md-btn.italic { font-style: italic; }
.hx-md-btn.mono { font-family: var(--mono, 'IBM Plex Mono', monospace); font-size: 11px; }
.hx-md-btn.on { color: var(--ink); background: var(--sunk); }
.hx-md-preview { margin-left: 4px; }
.hx-composer-md textarea { display: block; width: 100%; min-height: 26px; max-height: 180px; resize: none; border: 0; background: none; color: var(--ink); font: inherit; font-size: 15px; line-height: 1.55; padding: 6px 4px; outline: none; }
.hx-composer-md textarea::placeholder { color: var(--ink-3); }
.hx-composer-preview { min-height: 40px; max-height: 220px; overflow: auto; padding: 6px 4px; }
.hx-composer-preview .hx-md-p { margin: 0 0 8px; }
.hx-composer-foot { display: flex; align-items: center; gap: 8px; padding-top: 4px; }
.hx-composer-hint { font-size: 11px; color: var(--ink-3); white-space: nowrap; }
.hx-model-seat { min-width: 0; max-width: 220px; overflow: hidden; }
.hx-composer-foot .hx-send { margin-left: 2px; }
.hx-error { color: var(--bad, #c0392b); border-left: 2px solid currentColor; padding-left: 12px; }

/* A role's papers, in a reading overlay rather than a file tree. */
.hx-role-papers { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
.hx-paper-chip { border: 1px solid var(--line); background: var(--paper); color: var(--ink-2); border-radius: 999px; padding: 5px 11px; font: inherit; font-size: 12px; }
.hx-paper-chip:hover { color: var(--ink); border-color: var(--ink-3); }
.hx-paper-scrim { position: fixed; inset: 0; z-index: 80; background: rgba(0,0,0,.42); display: grid; place-items: center; padding: 24px; }
.hx-paper { width: min(860px, 100%); max-height: calc(100vh - 48px); display: flex; flex-direction: column; background: var(--paper); color: var(--ink); border: 1px solid var(--line); border-radius: 16px; box-shadow: 0 24px 80px rgba(0,0,0,.35); overflow: hidden; }
.hx-paper-head { display: flex; align-items: baseline; gap: 10px; padding: 12px 16px; border-bottom: 1px solid var(--line); background: var(--sunk); }
.hx-paper-title { font-size: 14px; font-weight: 600; }
.hx-paper-file { font-family: var(--mono, 'IBM Plex Mono', monospace); font-size: 11px; color: var(--ink-3); }
.hx-paper-body { overflow: auto; padding: 22px 26px 32px; line-height: 1.65; }
.hx-paper-body .hx-md-p { margin: 0 0 13px; }
.hx-paper-body pre { white-space: pre-wrap; overflow-wrap: anywhere; font-family: var(--mono, 'IBM Plex Mono', monospace); font-size: 12.5px; }

.hx-md-tablewrap { margin: 10px 0 16px; overflow-x: auto; border: 1px solid var(--line); border-radius: 10px; }
.hx-md-table { border-collapse: collapse; width: 100%; font-size: 13px; }
.hx-md-table th, .hx-md-table td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
.hx-md-table th { background: var(--sunk); font-weight: 600; color: var(--ink-2); }
.hx-md-table tr:last-child td { border-bottom: 0; }

/* The composer is a plain writing box. The Markdown is in the text, not in a toolbar. */
.hx-composer-simple { display: block; padding: 10px 10px 6px 14px; }
.hx-composer-row { display: flex; align-items: flex-end; gap: 8px; }
.hx-composer-simple textarea { flex: 1; display: block; width: 100%; min-height: 24px; max-height: 180px; resize: none; border: 0; background: none; color: var(--ink); font: inherit; font-size: 15px; line-height: 1.5; padding: 4px 0 6px; outline: none; }
.hx-composer-simple textarea::placeholder { color: var(--ink-3); }
.hx-composer-meta { display: flex; justify-content: flex-end; align-items: center; min-height: 0; padding-top: 2px; }
.hx-composer-meta:empty { display: none; }
.hx-model-seat { min-width: 0; max-width: 240px; overflow: hidden; font-size: 12px; color: var(--ink-3); }
.hx-model-seat button, .hx-model-seat [role="button"] { font-size: 12px; }

/* Hax working: a page being read, not the whole logo in a blue box. */
.hx-live-mark { position: relative; width: 34px; height: 34px; flex: none; border-radius: 10px; background: var(--sunk); border: 1px solid var(--line); overflow: hidden; }
.hx-live-mark::before { content: ''; position: absolute; left: 8px; right: 8px; top: 10px; height: 2px; border-radius: 1px; background: var(--line); box-shadow: 0 6px 0 var(--line), 0 12px 0 var(--line); }
.hx-live-mark::after { content: ''; position: absolute; left: 8px; right: 8px; top: 10px; height: 2px; border-radius: 1px; background: var(--accent); box-shadow: 0 0 8px color-mix(in srgb, var(--accent) 45%, transparent); animation: hx-read-sweep 1.6s cubic-bezier(.45,0,.55,1) infinite; }
@keyframes hx-read-sweep { 0%, 100% { transform: translateY(0); opacity: .45; } 50% { transform: translateY(12px); opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .hx-live-mark::after { animation: none; opacity: .8; transform: translateY(6px); } }

/* Copy is a quiet action on every message, not a menu. */
.hx-say-wrap { margin: 8px 0 6px; }
.hx-say-wrap .hx-say { margin: 0; }
.hx-you-wrap { margin: 18px 0 2px; text-align: right; }
.hx-you-wrap .hx-you { margin: 0; }
.hx-msg-tools { display: flex; align-items: center; gap: 2px; min-height: 22px; margin-top: 2px; opacity: .42; transition: opacity .14s; }
.hx-msg-tools.left { justify-content: flex-start; margin-left: -5px; }
.hx-msg-tools.right { justify-content: flex-end; margin-right: -5px; }
.hx-say-wrap:hover .hx-msg-tools, .hx-you-wrap:hover .hx-msg-tools, .hx-msg-tools:focus-within { opacity: 1; }
.hx-copy { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border: 0; border-radius: 6px; background: none; color: var(--ink-3); padding: 0; }
.hx-copy:hover { color: var(--ink); background: var(--sunk); }
.hx-copy.done { color: var(--accent); opacity: 1; }
.hx-copy.failed { color: var(--bad, #c0392b); opacity: 1; }
@media (hover: none) { .hx-msg-tools { opacity: .7; } }
`;
  }
});

// app/themes.css
var require_themes = __commonJS({
  "app/themes.css"(exports, module2) {
    module2.exports = "/* Themes (Plan 029 Part D). Each sets the same tokens for light and dark; the default, Hax, is the look the owner\n   approved on 11 December. --blue stays the accent's name in the prototype's older styles. */\n:root { --mark: #1b1b1b; --mark-edge: #000; --mark-dots: #3a3a3a; }\n\n/* Hax (default): the logo's near-black, warm off-white and blue */\n[data-skin='hax'][data-theme='light'] { --accent: #1c9ce5; --blue: #1c9ce5; --blue-text: #0b6ea8; }\n[data-skin='hax'][data-theme='dark'] { --accent: #1c9ce5; --blue: #1c9ce5; --blue-text: #6cc0f0; }\n\n/* Paper: an editorial calm, cream and ink, a terracotta accent, serif headings */\n[data-skin='paper'][data-theme='light'] { --bg: #f4efe6; --paper: #fbf8f2; --ink: #1f1b16; --ink-2: #4a433a; --ink-3: #8a8073; --line: #e4dccd; --sunk: #ece5d8; --accent: #c2603a; --blue: #c2603a; --blue-text: #9c4524; --blue-soft: rgba(194,96,58,.1); --mark: #2a241d; --mark-dots: #6b6156; }\n[data-skin='paper'][data-theme='dark'] { --bg: #1a1714; --paper: #221e1a; --ink: #efe7da; --ink-2: #cbbfae; --ink-3: #8f8475; --line: #332d27; --sunk: #1d1a16; --accent: #e07a50; --blue: #e07a50; --blue-text: #f0a07e; --blue-soft: rgba(224,122,80,.12); --mark: #2a241d; --mark-dots: #6b6156; }\n[data-skin='paper'] .st-h, [data-skin='paper'] .hx-say, [data-skin='paper'] .hx-list-head h1 { font-family: var(--serif); font-weight: 500; }\n\n/* Slate: cool and precise, blue-grey ground, an indigo accent */\n[data-skin='slate'][data-theme='light'] { --bg: #f3f4f7; --paper: #ffffff; --ink: #14161c; --ink-2: #3b4150; --ink-3: #737a8c; --line: #e1e4ea; --sunk: #eceef3; --accent: #5b5bd6; --blue: #5b5bd6; --blue-text: #4343b8; --blue-soft: rgba(91,91,214,.1); --mark: #1a1c24; --mark-dots: #444a5c; }\n[data-skin='slate'][data-theme='dark'] { --bg: #0f1115; --paper: #161920; --ink: #e6e8ee; --ink-2: #b4b9c6; --ink-3: #7c8293; --line: #242833; --sunk: #12141a; --accent: #7c7cf0; --blue: #7c7cf0; --blue-text: #a5a5f7; --blue-soft: rgba(124,124,240,.12); --mark: #1a1c24; --mark-dots: #444a5c; }\n\n/* Moss: soft and quiet, green-grey ground, a sage accent */\n[data-skin='moss'][data-theme='light'] { --bg: #f2f3ef; --paper: #fbfbf8; --ink: #171a16; --ink-2: #3d4439; --ink-3: #7b8475; --line: #e0e3da; --sunk: #e9ebe4; --accent: #4f8a5b; --blue: #4f8a5b; --blue-text: #376b42; --blue-soft: rgba(79,138,91,.1); --mark: #1c201b; --mark-dots: #4a5346; }\n[data-skin='moss'][data-theme='dark'] { --bg: #121411; --paper: #191c18; --ink: #e5e9e1; --ink-2: #b7beb0; --ink-3: #7f8878; --line: #272b25; --sunk: #151714; --accent: #74b383; --blue: #74b383; --blue-text: #9ccfa8; --blue-soft: rgba(116,179,131,.12); --mark: #1c201b; --mark-dots: #4a5346; }\n\n/* Contrast: for reading comfort, pure black and white, a strong blue */\n[data-skin='contrast'][data-theme='light'] { --bg: #ffffff; --paper: #ffffff; --ink: #000000; --ink-2: #1a1a1a; --ink-3: #4a4a4a; --line: #8a8a8a; --sunk: #f0f0f0; --accent: #0057d9; --blue: #0057d9; --blue-text: #0047b3; --blue-soft: rgba(0,87,217,.12); }\n[data-skin='contrast'][data-theme='dark'] { --bg: #000000; --paper: #0a0a0a; --ink: #ffffff; --ink-2: #ededed; --ink-3: #bdbdbd; --line: #6b6b6b; --sunk: #000000; --accent: #4da3ff; --blue: #4da3ff; --blue-text: #8cc4ff; --blue-soft: rgba(77,163,255,.16); }\n\n.hax-mark { display: block; flex: none; }\n.hx-brand { display: flex; align-items: center; gap: 10px; padding: 4px 10px 12px; font-weight: 700; font-size: 16px; letter-spacing: -0.01em; }\n.hx-brand b { color: var(--accent); font-weight: 700; }\n.sk-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 12px; margin: 10px 0 6px; }\n.sk-card { position: relative; border: 1px solid var(--line); border-radius: 14px; padding: 0; background: none; text-align: left; overflow: hidden; color: inherit; }\n.sk-card.on { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }\n.sk-prev { height: 86px; display: flex; gap: 8px; padding: 12px; align-items: flex-start; }\n.sk-prev .lines { flex: 1; display: flex; flex-direction: column; gap: 6px; padding-top: 4px; }\n.sk-prev .lines i { display: block; height: 6px; border-radius: 3px; }\n.sk-name { padding: 10px 12px; font-size: 14px; border-top: 1px solid var(--line); display: flex; justify-content: space-between; }\n.sk-name small { color: var(--ink-3); }\n.sig-row { display: flex; gap: 22px; align-items: center; flex-wrap: wrap; margin: 12px 0; }\n.sig-row figure { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 8px; font-size: 12.5px; color: var(--ink-3); }\n.hx-scan { background: linear-gradient(90deg, var(--ink-3) 0%, var(--ink-3) 40%, var(--accent) 50%, var(--ink-3) 60%, var(--ink-3) 100%); background-size: 250% 100%; -webkit-background-clip: text; background-clip: text; color: transparent !important; animation: hxscan 1.6s cubic-bezier(.45,0,.55,1) infinite; }\n@keyframes hxscan { from { background-position: 100% 0; } to { background-position: -50% 0; } }\n@media (prefers-reduced-motion: reduce) { .hx-scan { animation: none; color: var(--ink-3) !important; background: none; } }\n";
  }
});

// app/app.css
var require_app = __commonJS({
  "app/app.css"(exports, module2) {
    module2.exports = "/* The app fills the frame's centre; the prototype's own layout does the rest. */\nhtml, body { height: 100%; }\n.hx-app { height: 100vh; width: 100%; background: var(--bg); color: var(--ink); overflow: hidden; }\n.hx-app .hx-shell { height: 100vh; }\n.hx-loading, .hx-boot { height: 100vh; display: flex; align-items: center; justify-content: center; gap: 10px; color: var(--ink-3); font: 15px var(--font); background: var(--bg); }\n.hx-boot { color: #8a8780; }\n.hx-app-error { position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); z-index: 80; margin: 0; padding: 10px 14px; border-radius: 10px; background: var(--ink); color: var(--bg); font-size: 13px; max-width: 80vw; }\n.hx-side-empty { color: var(--ink-3); font-size: 13px; padding: 6px 10px; margin: 0; }\n.hx-side-thread { display: flex; align-items: center; border-radius: 9px; min-width: 0; }\n.hx-side-thread:hover, .hx-side-thread.active { background: var(--line); }\n.hx-side-thread-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; border: 0; background: none; color: var(--ink); text-align: left; padding: 7px 10px; font-size: 14px; }\n.hx-side-pin { border: 0; background: none; color: var(--ink-3); padding: 4px 8px; opacity: 0; font-size: 14px; }\n.hx-side-thread:hover .hx-side-pin { opacity: 1; }\n.hx-side-state { width: 7px; height: 7px; border-radius: 50%; background: var(--blue); flex: none; animation: pulse 1.4s ease-in-out infinite; }\n@media (prefers-reduced-motion: reduce) { .hx-side-state { animation: none; } }\n\n/* The prototype's sidebar entries are links; the live ones are buttons, so take the browser's chrome off them. */\n.hx-side button { background: none; border: 0; text-align: left; font: inherit; color: inherit; }\n.hx-side .hx-side-new, .hx-side .hx-side-item { width: 100%; }\n.hx-side .hx-side-item.active { background: var(--line); color: var(--ink); }\n.hx-side .hx-side-new { white-space: nowrap; }\n/* The first application panel: the role Hax is packing and the browser tab it opened. */\n.hx-walk-scrim { position: fixed; inset: 0; z-index: 69; background: rgba(0,0,0,.42); display: grid; place-items: center; padding: 18px; }\n.hx-walk { z-index: 70; width: min(440px, calc(100vw - 36px)); max-height: min(620px, calc(100vh - 40px)); overflow-y: auto; padding: 18px 18px 16px; border: 1px solid var(--line); border-radius: 16px; background: var(--paper); color: var(--ink); box-shadow: var(--shadow); }\n.hx-walk-head { display: flex; align-items: center; justify-content: space-between; }\n.hx-walk-kicker { font-size: 12px; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-3); font-weight: 600; }\n.hx-walk h2 { font-size: 20px; margin: 8px 0 2px; }\n.hx-walk p { font-size: 14px; color: var(--ink-2); line-height: 1.5; }\n.hx-walk-note { color: var(--ink-3); font-size: 13px; }\n.hx-walk-ask { display: grid; gap: 6px; margin: 10px 0 2px; padding-top: 10px; border-top: 1px solid var(--line); }\n.hx-walk-ask label { font-size: 14px; color: var(--ink); }\n.hx-walk-ask textarea { width: 100%; border: 1px solid var(--line); border-radius: 9px; background: var(--bg); color: var(--ink); padding: 8px 10px; font: inherit; font-size: 14px; resize: vertical; }\n.hx-walk-ask button { justify-self: start; }\n.hx-toast { position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); z-index: 80; display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-radius: 12px; background: var(--ink); color: var(--bg); font-size: 14px; max-width: min(680px, calc(100vw - 36px)); }\n.hx-toast .link { color: var(--accent); }\n\n\n/* The browser's status: a chip in the header and a compact view in Hax's turn, never a side pane. */\n.hx-browser-chip { display: inline-flex; align-items: center; gap: 6px; max-width: 250px; padding: 4px 9px; border: 1px solid var(--line); border-radius: 999px; font-size: 12px; color: var(--ink-2); background: var(--sunk); }\n.hx-browser-chip .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--ink-3); }\n.hx-browser-chip.working .dot { background: var(--accent); animation: hx-pulse 1.4s ease-in-out infinite; }\n.hx-browser-chip.waiting .dot, .hx-browser-chip.blocked .dot, .hx-browser-chip.stopped .dot { background: #e0a63a; }\n.hx-browser-chip-host { font-weight: 600; max-width: 110px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.hx-browser-chip-action { color: var(--ink-3); max-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.hx-bview { margin: 10px 0 4px; border: 1px solid var(--line); border-radius: 14px; background: var(--paper); overflow: hidden; }\n.hx-bview-head { width: 100%; display: flex; align-items: center; gap: 8px; padding: 11px 14px; background: none; border: 0; color: var(--ink); text-align: left; cursor: pointer; }\n.hx-bview-head .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--ink-3); }\n.hx-bview.working .hx-bview-head .dot { background: var(--accent); animation: hx-pulse 1.4s ease-in-out infinite; }\n.hx-bview.waiting .hx-bview-head .dot, .hx-bview.blocked .hx-bview-head .dot, .hx-bview.stopped .hx-bview-head .dot { background: #e0a63a; }\n.hx-bview-title { font-size: 13px; font-weight: 700; }\n.hx-bview-host { font-size: 13px; color: var(--ink-3); }\n.hx-bview-state { font-size: 12px; color: var(--ink-2); }\n.hx-bview-now { padding: 0 14px 10px 30px; font-size: 12px; color: var(--ink-2); }\n.hx-bview-body { border-top: 1px solid var(--line); padding: 10px 14px 12px; }\n.hx-bview-page { font-size: 12px; color: var(--ink-2); overflow-wrap: anywhere; }\n.hx-bview-meta { display: flex; flex-wrap: wrap; gap: 10px; margin: 6px 0 8px; font-size: 11px; color: var(--ink-3); }\n.hx-bview-meta .bad, .hx-bview-error, .hx-bview-ok.bad { color: #e06a5a; }\n.hx-bview-actions { display: grid; gap: 4px; }\n.hx-bview-action { display: flex; align-items: center; gap: 7px; font-size: 12px; min-width: 0; }\n.hx-bview-ok { width: 6px; height: 6px; border-radius: 50%; background: #5aa77a; flex: none; }\n.hx-bview-action-label { color: var(--ink-2); }\n.hx-bview-action-detail { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 260px; }\n.hx-bview-error { max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n@keyframes hx-pulse { 50% { opacity: .35; } }\n\n/* The waiting deck: compact, one card on top, and a foot that sits on one line. */\n.hx-deck { margin: 2px 0 16px; }\n.hx-deck .dk { height: 224px; margin: 8px 0 2px; }\n.hx-deck .dk-card { min-height: 196px; padding: 18px 20px 14px; }\n.hx-deck .dk-co { font-size: 20px; }\n.hx-deck-foot { display: flex; align-items: center; gap: 12px; font-size: 12px; margin-top: 4px; }\n.hx-deck-foot .grow { flex: 1; }\n.hx-deck-receipt { color: var(--ink-2); }\n.hx-deck-empty-line { display: flex; align-items: center; gap: 8px; color: var(--ink-3); font-size: 14px; padding: 10px 2px 6px; }\n\n.hx-fence { margin: 10px 0 4px; border: 1px solid var(--line); border-radius: 14px; background: var(--paper); overflow: hidden; }\n.hx-fence-row { width: 100%; display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: 0; border-bottom: 1px solid var(--line); background: none; color: var(--ink); text-align: left; cursor: pointer; }\n.hx-fence-row:last-child { border-bottom: 0; }\n.hx-fence-row:hover { background: var(--sunk); }\n.hx-fence-tile { width: 28px; height: 28px; border-radius: 8px; background: var(--sunk); display: grid; place-items: center; font-size: 12px; font-weight: 700; color: var(--ink-2); }\n.hx-fence-main { display: grid; gap: 2px; min-width: 0; }\n.hx-fence-title { font-size: 14px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.hx-fence-sub { font-size: 12px; color: var(--ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.hx-fence-verdict { margin-left: auto; font-size: 11px; color: var(--ink-3); text-transform: lowercase; }\n.hx-fence-code { margin: 8px 0; padding: 10px; border: 1px dashed var(--line); border-radius: 10px; font-size: 12px; color: var(--ink-2); white-space: pre-wrap; }\n.hx-choice { padding: 12px; }\n.hx-choice-q { font-size: 14px; margin-bottom: 8px; }\n.hx-choice-btns { display: flex; flex-wrap: wrap; gap: 6px; }\n\n.dk-ext { display: inline-flex; vertical-align: middle; margin-left: 7px; color: var(--ink-3); text-decoration: none; }\n.dk-ext:hover { color: var(--blue-text); }\n.dk-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-top: 9px; font-size: 11.5px; color: var(--ink-3); }\n.dk-meta .dk-score { color: var(--blue-text); border: 1px solid var(--line); border-radius: 6px; padding: 1px 5px; }\n.hx-deck .dk { height: 240px; }\n.hx-deck .dk-card { min-height: 214px; }\n\n/* Roles: the list of what Hax has read, classified by the lines in the model, with the advert beside it. */\n.hx-roles { padding-bottom: 24px; }\n.hx-roles-tabs { overflow-x: auto; flex-wrap: nowrap; padding-bottom: 2px; }\n.hx-roles-split { display: grid; grid-template-columns: minmax(280px, 0.9fr) minmax(320px, 1.1fr); gap: 18px; align-items: start; margin-top: 8px; }\n.hx-roles-list { border: 1px solid var(--line); border-radius: 14px; overflow: auto; max-height: calc(100vh - 190px); background: var(--paper); }\n.hx-role-row { width: 100%; display: flex; align-items: center; gap: 10px; border: 0; border-bottom: 1px solid var(--line); background: none; color: var(--ink); text-align: left; padding: 10px 12px; cursor: pointer; }\n.hx-role-row:last-child { border-bottom: 0; }\n.hx-role-row:hover { background: var(--sunk); }\n.hx-role-row.on { background: var(--sunk); box-shadow: inset 2px 0 0 var(--accent); }\n.hx-role-main { display: grid; gap: 2px; min-width: 0; flex: 1; }\n.hx-role-company { font-size: 13.5px; font-weight: 600; }\n.hx-role-title { font-size: 12px; color: var(--ink-3); }\n.hx-role-side { display: grid; gap: 2px; text-align: right; flex: none; }\n.hx-role-score { font-size: 11px; color: var(--blue-text); min-height: 14px; }\n.hx-role-date { font-size: 10.5px; color: var(--ink-3); }\n.hx-role-detail { border: 1px solid var(--line); border-radius: 16px; background: var(--paper); padding: 18px; position: sticky; top: 4px; max-height: calc(100vh - 190px); overflow: auto; }\n.hx-role-kicker { font-size: 11px; letter-spacing: .05em; text-transform: uppercase; color: var(--ink-3); font-weight: 600; }\n.hx-role-head h2 { font-size: 22px; margin: 6px 0 2px; }\n.hx-role-head p { font-size: 14px; color: var(--ink-2); margin: 0 0 10px; }\n.hx-role-badges { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 12px; }\n.hx-role-badge { font-size: 11px; padding: 2px 7px; border: 1px solid var(--line); border-radius: 999px; color: var(--ink-2); }\n.hx-role-badge.apply { color: var(--blue-text); border-color: color-mix(in srgb, var(--accent) 40%, var(--line)); }\n.hx-role-badge.score { color: var(--blue-text); }\n.hx-role-badge.quiet { color: var(--ink-3); }\n.hx-role-actions { display: flex; gap: 6px; flex-wrap: wrap; padding-bottom: 12px; border-bottom: 1px solid var(--line); }\n.hx-role-actions .btn { display: inline-flex; align-items: center; gap: 5px; text-decoration: none; }\n.hx-role-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px 14px; margin: 12px 0; }\n.hx-role-facts span { display: grid; gap: 1px; font-size: 12px; color: var(--ink-2); min-width: 0; }\n.hx-role-facts b { font-size: 10px; text-transform: uppercase; letter-spacing: .04em; color: var(--ink-3); font-weight: 600; }\n.hx-role-advert { display: grid; gap: 8px; font-size: 12.5px; line-height: 1.55; color: var(--ink-2); }\n.hx-role-advert p { margin: 0; }\n.hx-role-papers { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--line); }\n.hx-role-papers span { font-size: 10.5px; color: var(--ink-3); border: 1px solid var(--line); border-radius: 5px; padding: 2px 5px; }\n.hx-role-empty { color: var(--ink-3); font-size: 13px; padding: 30px 10px; text-align: center; }\n@media (max-width: 900px) { .hx-roles-split { grid-template-columns: 1fr; } .hx-role-detail { position: static; max-height: none; } .hx-roles-list { max-height: 45vh; } }\n\n.hx-roles-tabs .hx-tab { white-space: nowrap; flex: none; }\n.hx-roles-split { grid-template-columns: minmax(300px, 1fr) minmax(360px, 1.15fr); }\n\n/* Swipe tags sit across the card, clear of the label row. */\n.dk-tag { top: 46%; font-size: 12px; padding: 3px 8px; background: var(--paper); }\n.dk-tag.yes { right: 14px; }\n.dk-tag.no { left: 14px; }\n\n/* Hax at work: a spinning mark, the steps this turn has actually taken, and a timer. */\n.hx-live { display: flex; align-items: flex-start; gap: 12px; padding: 14px 16px; margin: 6px -4px; border: 1px solid var(--line); border-radius: 14px; background: var(--paper); }\n.hx-live-orbit { position: relative; width: 34px; height: 34px; flex: none; display: grid; place-items: center; }\n.hx-live-orbit::before { content: ''; position: absolute; inset: -4px; border-radius: 12px; border: 1.5px solid transparent; border-top-color: var(--accent); border-right-color: color-mix(in srgb, var(--accent) 35%, transparent); animation: hx-spin 1.3s linear infinite; }\n.hx-live-copy { min-width: 0; flex: 1; display: grid; gap: 7px; }\n.hx-live-head { display: flex; align-items: baseline; gap: 10px; }\n.hx-live-title { font-size: 13px; font-weight: 600; color: var(--ink); }\n.hx-live-time { margin-left: auto; font-size: 11px; color: var(--ink-3); font-variant-numeric: tabular-nums; }\n.hx-live-steps { display: grid; gap: 4px; }\n.hx-live-step { display: flex; align-items: center; gap: 7px; height: auto; position: static; overflow: visible; font-size: 12px; color: var(--ink-3); }\n.hx-live-step .hx-live-dot { width: 7px; height: 7px; border-radius: 50%; border: 1px solid var(--line); flex: none; }\n.hx-live-step.done .hx-live-dot { background: var(--ink-3); border-color: var(--ink-3); opacity: .55; }\n.hx-live-step.done .hx-live-word { opacity: .55; }\n.hx-live-step.now .hx-live-dot { border-color: var(--accent); background: var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 15%, transparent); }\n.hx-live-step.now .hx-live-word { font-weight: 500; color: transparent; background: linear-gradient(90deg, var(--ink-2) 20%, var(--accent) 50%, var(--ink-2) 80%); background-size: 200% 100%; -webkit-background-clip: text; background-clip: text; animation: hx-shimmer 1.6s linear infinite; }\n.hx-live-step span { position: static; white-space: nowrap; }\n@keyframes hx-spin { to { transform: rotate(360deg); } }\n@keyframes hx-shimmer { to { background-position: -200% 0; } }\n@media (prefers-reduced-motion: reduce) { .hx-live-orbit::before, .hx-live-step.now .hx-live-word { animation: none; } .hx-live-step.now .hx-live-word { color: var(--ink); background: none; } }\n\n/* Roles fills the window: the list and the advert share the width, no centred 720px column. */\n.hx-roles { padding: 18px clamp(18px, 3.4vw, 64px) 24px; max-width: none; }\n.hx-roles-split { width: 100%; grid-template-columns: minmax(320px, 0.95fr) minmax(420px, 1.2fr); }\n@media (min-width: 1600px) { .hx-roles-split { grid-template-columns: minmax(420px, 0.85fr) minmax(620px, 1.35fr); gap: 24px; } }\n";
  }
});

// app/places.css
var require_places = __commonJS({
  "app/places.css"(exports, module2) {
    module2.exports = "/* Plan 032 S1: the places. Colour codes from the design: warm red is urgent and nothing else; Hax blue is new and\n   actions. */\n\n/* A place: its header and page, inside the app's own look. */\n.hx-place { display: flex; flex-direction: column; }\n.hx-place-head { border-bottom: 1px solid var(--line); }\n.hx-place-title { margin: 0; font-size: 14px; font-weight: 600; color: var(--ink); }\n.hx-place .hx-page { overflow: auto; }\n.hx-place-note { color: var(--ink-3); font-size: 14px; line-height: 1.5; max-width: 560px; margin: 8px 0; }\n.hx-place-sub { font-size: 13px; font-weight: 600; color: var(--ink-2); margin: 20px 0 6px; }\n\n/* For you's button: a count, warm red when anything is urgent. */\n.hx-foryou { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 10px; border-radius: 9px; border: 1px solid var(--line); background: var(--paper, transparent); color: var(--ink-2); font: inherit; font-size: 13px; cursor: pointer; }\n.hx-foryou:hover { color: var(--ink); background: var(--sunk); }\n.hx-foryou-count { min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; display: grid; place-items: center; font-size: 11px; font-weight: 600; background: var(--blue); color: var(--dsw-alias-label-on-color); }\n.hx-foryou.has-urgent .hx-foryou-count { background: #d92d3a; }\n[data-theme='dark'] .hx-foryou.has-urgent .hx-foryou-count { background: #f2555f; color: var(--dsw-alias-bg-base); }\n.hx-foryou.has-urgent { border-color: #d92d3a; }\n[data-theme='dark'] .hx-foryou.has-urgent { border-color: #f2555f; }\n.hx-foryou-dot { width: 7px; height: 7px; flex: none; border-radius: 50%; background: var(--blue); display: inline-block; }\n\n/* Plan 032 S2: For you in DSH's conversation header (the Hax place); the label and button sit in the leading seat. */\n.hx-convo-head { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }\n.hx-convo-head .hx-foryou { height: 28px; }\n\n/* Your brief. */\n.hx-brief-counts { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; margin: 8px 0 0; }\n.hx-brief-counts div { border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; }\n.hx-brief-counts dt { font-size: 12px; color: var(--ink-3); }\n.hx-brief-counts dd { margin: 2px 0 0; font-size: 20px; font-weight: 600; color: var(--ink); }\n.hx-brief-qs { margin: 0; padding-left: 18px; color: var(--ink-2); font-size: 14px; line-height: 1.55; max-width: 640px; }\n.hx-brief-qs li { margin: 4px 0; }\n\n/* A page inside a place: the place, then where you are. */\n.hx-place-crumb { display: flex; align-items: center; gap: 6px; min-width: 0; color: var(--ink-3); font-size: 14px; }\n.hx-place-up { border: 0; background: none; padding: 2px 4px; margin-left: -4px; border-radius: 6px; color: var(--ink-3); font: inherit; cursor: pointer; }\n.hx-place-up:hover { color: var(--ink); background: var(--sunk); }\n.hx-place-crumb .hx-place-title { min-width: 0; }\n\n/* Plan 032 S2: For you's sheet over the dimmed whole window and its once-only urgent pop-up. Surfaces, text, borders\n   and hover follow DSH's tokens; warm red is urgent and nothing else; Hax blue is new and actions; green is done. */\n.hx-fy-layer {\n  --hx-fy-urgent: #d92d3a;\n  --hx-fy-surface: var(--dsw-alias-bg-layer-1);\n  --hx-fy-surface-2: var(--dsw-alias-bg-layer-2);\n  --hx-fy-text: var(--dsw-alias-label-primary);\n  --hx-fy-text-2: var(--dsw-alias-label-secondary);\n  --hx-fy-text-3: var(--dsw-alias-label-tertiary);\n  --hx-fy-line: var(--dsw-alias-border-l1);\n  --hx-fy-line-2: var(--dsw-alias-border-l2);\n  --hx-fy-hover: var(--dsw-alias-interactive-bg-hover);\n  position: fixed;\n  inset: 0;\n  z-index: 70;\n  pointer-events: none;\n  color: var(--hx-fy-text);\n  font-family: var(--font);\n  font-size: 13px;\n  line-height: 1.45;\n}\n.hx-fy-layer[data-theme='dark'] { --hx-fy-urgent: #f2555f; }\n.hx-fy-scrim { position: fixed; inset: 0; background: var(--dsw-alias-bg-mask-1); pointer-events: auto; animation: hx-fy-fade .18s ease-out; }\n.hx-fy-sheet {\n  position: fixed;\n  top: 0;\n  right: 0;\n  bottom: 0;\n  width: 400px;\n  max-width: 100vw;\n  z-index: 1;\n  display: flex;\n  flex-direction: column;\n  pointer-events: auto;\n  background: var(--hx-fy-surface);\n  color: var(--hx-fy-text);\n  border-left: 1px solid var(--hx-fy-line-2);\n  box-shadow: var(--shadow);\n  animation: hx-fy-slide .2s ease-out;\n}\n.hx-fy-layer[data-compact='true'] .hx-fy-sheet { width: 100vw; max-width: 100vw; border-left: 0; }\n.hx-fy-head { display: flex; align-items: center; gap: 8px; padding: 16px 14px 10px 18px; flex: none; }\n.hx-fy-head h2 { margin: 0; font-size: 17px; font-weight: 600; color: var(--hx-fy-text); flex: 1; }\n.hx-fy-body { flex: 1; min-height: 0; overflow-y: auto; padding: 0 12px 24px; }\n.hx-fy-note { margin: 0 6px 10px; padding: 8px 10px; border-radius: 8px; background: var(--hx-fy-surface-2); color: var(--hx-fy-text-2); font-size: 12.5px; }\n.hx-fy-sec { margin-top: 4px; }\n.hx-fy-sec + .hx-fy-sec { margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--hx-fy-line); }\n.hx-fy-sec-head { display: flex; align-items: center; gap: 6px; padding: 4px 4px 6px; }\n.hx-fy-fold { display: inline-flex; align-items: center; gap: 6px; border: 0; background: none; color: var(--hx-fy-text); font: inherit; font-weight: 600; padding: 4px 4px; border-radius: 7px; cursor: pointer; }\n.hx-fy-fold:hover { background: var(--hx-fy-hover); }\n.hx-fy-chev { display: inline-flex; color: var(--hx-fy-text-3); transition: transform .15s ease; transform: rotate(-90deg); }\n.hx-fy-chev.is-open { transform: none; }\n.hx-fy-count { color: var(--hx-fy-text-3); font-weight: 400; font-variant-numeric: tabular-nums; }\n.hx-fy-urg { color: var(--hx-fy-urgent); font-size: 12px; font-weight: 600; }\n.hx-fy-newcount { color: var(--blue-text, var(--blue)); font-size: 12px; font-weight: 600; }\n.hx-fy-link { border: 0; background: none; color: var(--blue-text, var(--blue)); font: inherit; font-size: 12.5px; padding: 3px 4px; border-radius: 6px; cursor: pointer; }\n.hx-fy-link:hover { background: var(--hx-fy-hover); text-decoration: underline; }\n.hx-fy-clear { margin-left: auto; }\n.hx-fy-list { display: flex; flex-direction: column; gap: 4px; }\n.hx-fy-empty { margin: 4px 6px 8px; color: var(--hx-fy-text-3); font-size: 13px; }\n.hx-fy-card { position: relative; border: 1px solid var(--hx-fy-line); border-radius: 11px; background: var(--hx-fy-surface); transition: border-color .15s ease, background .15s ease; }\n.hx-fy-card:hover { background: var(--hx-fy-hover); }\n.hx-fy-card.is-open { background: var(--hx-fy-hover); border-color: var(--hx-fy-line-2); }\n.hx-fy-card.is-urgent { border-left: 3px solid var(--hx-fy-urgent); }\n.hx-fy-card-main { display: flex; flex-direction: column; gap: 3px; width: 100%; border: 0; background: none; color: inherit; text-align: left; padding: 10px 34px 10px 12px; font: inherit; cursor: pointer; border-radius: 10px; }\n.hx-fy-card-meta { display: flex; align-items: baseline; gap: 7px; min-width: 0; font-size: 12px; color: var(--hx-fy-text-3); }\n.hx-fy-kind { font-weight: 600; color: var(--hx-fy-text-2); white-space: nowrap; }\n.hx-fy-work { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; flex: 1; }\n.hx-fy-when { white-space: nowrap; font-weight: 500; }\n.hx-fy-when.is-urgent { color: var(--hx-fy-urgent); }\n.hx-fy-card-title { display: flex; align-items: center; gap: 7px; min-width: 0; font-size: 13.5px; font-weight: 500; color: var(--hx-fy-text); }\n.hx-fy-title-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; flex: 1; }\n.hx-fy-newtag { flex: none; font-size: 10px; font-weight: 700; letter-spacing: .03em; text-transform: uppercase; color: var(--blue-text, var(--blue)); border: 1px solid color-mix(in srgb, var(--blue) 45%, var(--hx-fy-line-2)); border-radius: 999px; padding: 0 5px; }\n.hx-fy-x { position: absolute; top: 7px; right: 7px; width: 24px; height: 24px; border: 0; border-radius: 7px; background: none; color: var(--hx-fy-text-3); font: inherit; font-size: 14px; line-height: 1; display: grid; place-items: center; cursor: pointer; }\n.hx-fy-head .hx-fy-x { position: static; }\n.hx-fy-x:hover { color: var(--hx-fy-text); background: var(--hx-fy-hover); }\n.hx-fy-card-more { padding: 0 12px 12px; display: flex; flex-direction: column; gap: 8px; }\n.hx-fy-card-more p { margin: 0; color: var(--hx-fy-text-2); font-size: 13px; line-height: 1.5; }\n.hx-fy-card-more .hx-fy-urgwhy { color: var(--hx-fy-urgent); font-size: 12px; font-weight: 600; }\n.hx-fy-card-more .hx-fy-why, .hx-fy-card-more .hx-fy-meanwhile { color: var(--hx-fy-text-3); font-size: 12.5px; }\n.hx-fy-open { align-self: flex-start; }\n.hx-fy-paper { margin: 0 0 12px; border: 1px solid var(--hx-fy-line-2); border-radius: 11px; background: var(--hx-fy-surface-2); overflow: hidden; }\n.hx-fy-paper-head { display: flex; align-items: center; gap: 8px; padding: 9px 8px 9px 12px; border-bottom: 1px solid var(--hx-fy-line); color: var(--hx-fy-text); font-size: 13px; }\n.hx-fy-paper-head strong { flex: 1; min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.hx-fy-paper-head .hx-fy-x { position: static; flex: none; }\n.hx-fy-paper-text { margin: 0; padding: 12px; max-height: 44vh; overflow: auto; white-space: pre-wrap; word-break: break-word; color: var(--hx-fy-text-2); font-family: var(--mono, ui-monospace, monospace); font-size: 12px; line-height: 1.55; }\n.hx-fy-answers { display: flex; flex-wrap: wrap; gap: 6px; }\n.hx-fy-reply { display: flex; gap: 6px; align-items: center; }\n.hx-fy-reply input { flex: 1; min-width: 0; height: 32px; border: 1px solid var(--hx-fy-line-2); border-radius: 8px; background: var(--hx-fy-surface); color: var(--hx-fy-text); padding: 0 10px; font: inherit; font-size: 13px; outline: none; }\n.hx-fy-reply input:focus { border-color: var(--blue); }\n.hx-fy-reply input::placeholder { color: var(--hx-fy-text-3); }\n.hx-fy-btn { border: 1px solid var(--hx-fy-line-2); background: var(--hx-fy-surface); color: var(--hx-fy-text); border-radius: 999px; padding: 6px 13px; font: inherit; font-size: 12.5px; font-weight: 500; cursor: pointer; }\n.hx-fy-btn:hover { background: var(--hx-fy-hover); }\n.hx-fy-btn.is-primary { background: var(--blue); border-color: var(--blue); color: var(--dsw-alias-label-on-color); font-weight: 600; }\n.hx-fy-btn.is-primary:hover { filter: brightness(1.05); }\n.hx-fy-btn.quiet { border-color: transparent; background: transparent; color: var(--hx-fy-text-2); }\n.hx-fy-btn.quiet:hover { background: var(--hx-fy-hover); }\n.hx-fy-btn:disabled { opacity: .5; cursor: default; }\n.hx-fy-btn.is-done { color: var(--dsw-alias-state-success-primary); }\n.hx-fy-away { margin-top: 4px; padding-top: 6px; border-top: 1px dashed var(--hx-fy-line); }\n.hx-fy-away-card { display: flex; align-items: center; gap: 8px; padding: 7px 6px; border-radius: 8px; color: var(--hx-fy-text-2); font-size: 12.5px; }\n.hx-fy-away-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.hx-fy-update { position: relative; display: flex; align-items: flex-start; gap: 8px; padding: 8px 30px 8px 8px; border-radius: 9px; }\n.hx-fy-update:hover { background: var(--hx-fy-hover); }\n.hx-fy-update .hx-fy-x { top: 8px; right: 4px; }\n.hx-fy-dot { width: 7px; height: 7px; flex: none; margin-top: 5px; border-radius: 50%; background: var(--blue); }\n.hx-fy-dot.is-read { background: transparent; box-shadow: inset 0 0 0 1px var(--hx-fy-line-2); }\n.hx-fy-update-main { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: 8px; border: 0; background: none; color: inherit; text-align: left; padding: 0; font: inherit; cursor: pointer; }\n.hx-fy-update-main:disabled, span.hx-fy-update-main { cursor: default; }\n.hx-fy-update-text { flex: 1; min-width: 0; color: var(--hx-fy-text-2); font-size: 12.5px; line-height: 1.45; }\n.hx-fy-update.is-unread .hx-fy-update-text { color: var(--hx-fy-text); }\n.hx-fy-time { flex: none; color: var(--hx-fy-text-3); font-size: 11px; white-space: nowrap; }\n.hx-fy-pop { position: fixed; top: 60px; right: 16px; z-index: 2; width: 360px; max-width: calc(100vw - 32px); pointer-events: auto; background: var(--hx-fy-surface); color: var(--hx-fy-text); border: 1px solid var(--hx-fy-urgent); border-left: 3px solid var(--hx-fy-urgent); border-radius: 12px; box-shadow: var(--shadow); padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; animation: hx-fy-slide .2s ease-out; }\n.hx-fy-pop-head { display: flex; align-items: center; gap: 7px; padding-right: 20px; }\n.hx-fy-pop-head .hx-fy-x { top: 8px; right: 8px; }\n.hx-fy-pop-tag { color: var(--hx-fy-urgent); font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; }\n.hx-fy-pop-work { color: var(--hx-fy-text-3); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }\n.hx-fy-pop-title { margin: 0; color: var(--hx-fy-text); font-size: 13.5px; font-weight: 500; line-height: 1.45; }\n.hx-fy-pop-actions { display: flex; gap: 6px; align-items: center; }\n@keyframes hx-fy-slide { from { transform: translateX(18px); opacity: 0; } }\n@keyframes hx-fy-fade { from { opacity: 0; } }\n@media (prefers-reduced-motion: reduce) { .hx-fy-sheet, .hx-fy-pop, .hx-fy-scrim { animation: none; } }\n@media (max-width: 600px) { .hx-fy-sheet { width: 100vw; max-width: 100vw; border-left: 0; } .hx-fy-pop { top: auto; bottom: 16px; left: 16px; right: 16px; width: auto; } }\n\n/* Plan 032 H1: the pages reached from inside Jobs and You, styled from DSH's own tokens. */\n.hx-place-subnav { display: flex; align-items: center; gap: 4px; margin-left: 8px; min-width: 0; }\n.hx-place-subnav button { border: 1px solid transparent; border-radius: 7px; background: none; color: var(--dsw-alias-label-secondary); padding: 3px 8px; font: inherit; font-size: 12.5px; line-height: 18px; cursor: pointer; white-space: nowrap; }\n.hx-place-subnav button:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }\n.hx-place-subnav button.on { background: var(--dsw-alias-interactive-bg-hover); border-color: var(--dsw-alias-border-l1); color: var(--dsw-alias-label-primary); font-weight: 500; }\n.hx-place-subnav button:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: -2px; }\n";
  }
});

// app/jobs.css
var require_jobs = __commonJS({
  "app/jobs.css"(exports, module2) {
    module2.exports = `/* Plan 032 S4: Jobs and A job. Tokens only for text, lines, surfaces and hover; warm red is the one literal colour, in
   the light and dark pair, and is used only for a deadline, a stopped check and "only you" on a form field. Row metrics
   match the rest of the app: 13 to 14px text, quiet 12px lines, chips and buttons 12.5px. */

.hx-jobs, .hx-job { --hx-jobs-urgent: #d92d3a; min-width: 0; color: var(--ink); }
.hx-app[data-theme='dark'] .hx-jobs, .hx-app[data-theme='dark'] .hx-job { --hx-jobs-urgent: #f2555f; }

/* ---------- Jobs: the watch, the tabs, the path filter, the rows ---------- */
.hx-jobs { width: 100%; max-width: 1120px; margin: 0 auto; padding: 18px clamp(18px, 3.4vw, 56px) 48px; }
.hx-jobs-watch { display: flex; align-items: center; gap: 11px; flex-wrap: wrap; padding: 10px 14px; margin: 0 0 16px; border: 1px solid var(--line); border-radius: 14px; background: var(--paper); min-width: 0; }
.hx-jobs-watch-icon { display: inline-flex; color: var(--ink-3); flex: none; }
.hx-jobs-watch-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1 1 260px; }
.hx-jobs-watch-title { font-size: 13.5px; font-weight: 600; color: var(--ink); line-height: 1.35; }
.hx-jobs-watch-line { font-size: 12.5px; color: var(--ink-3); line-height: 1.45; overflow-wrap: anywhere; }
.hx-jobs-watch-side { display: flex; align-items: center; gap: 10px; margin-left: auto; flex: none; flex-wrap: wrap; }
.hx-jobs-next { font-family: var(--mono, ui-monospace, monospace); font-size: 11.5px; color: var(--ink-3); white-space: nowrap; }
.hx-jobs-link { border: 1px solid var(--line); border-radius: 999px; background: var(--paper); color: var(--ink-2); padding: 5px 11px; font: inherit; font-size: 12.5px; line-height: 18px; white-space: nowrap; cursor: pointer; }
.hx-jobs-link:hover { color: var(--ink); background: var(--sunk); border-color: var(--ink-3); }
.hx-jobs-link:focus-visible, .hx-jobs-tab:focus-visible, .hx-jobs-pf:focus-visible, .hx-jrow-main:focus-visible, .hx-jobs .btn:focus-visible, .hx-job .btn:focus-visible, .hx-job-back:focus-visible, .hx-job-tab:focus-visible, .hx-job-ext:focus-visible, .hx-job-person:focus-visible, .hx-job-side-link:focus-visible, .hx-job-paper > summary:focus-visible, .hx-job-fold > summary:focus-visible, .hx-job-record > summary:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, var(--accent)); outline-offset: 2px; }

.hx-jobs-tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--line); overflow-x: auto; scrollbar-width: none; min-width: 0; }
.hx-jobs-tabs::-webkit-scrollbar, .hx-job-tabs::-webkit-scrollbar, .hx-job-track::-webkit-scrollbar { display: none; }
.hx-jobs-tab { display: inline-flex; align-items: baseline; gap: 7px; flex: none; padding: 9px 12px; border: 0; border-bottom: 2px solid transparent; margin-bottom: -1px; background: none; color: var(--ink-3); font: inherit; font-size: 13.5px; line-height: 20px; white-space: nowrap; cursor: pointer; }
.hx-jobs-tab:hover { color: var(--ink); }
.hx-jobs-tab.on { color: var(--ink); border-bottom-color: var(--accent); font-weight: 500; }
.hx-jobs-tab-count { font-family: var(--mono, ui-monospace, monospace); font-size: 11.5px; font-weight: 400; color: var(--ink-3); font-variant-numeric: tabular-nums; }
.hx-jobs-tab.on .hx-jobs-tab-count { color: var(--ink-2); }
.hx-jobs-about { font-size: 13px; line-height: 1.45; color: var(--ink-3); margin: 10px 0 12px; max-width: 720px; }
.hx-jobs-paths { display: flex; gap: 6px; flex-wrap: wrap; margin: 0 0 12px; }
.hx-jobs-pf { border: 1px solid var(--line); border-radius: 999px; background: var(--paper); color: var(--ink-2); padding: 3px 10px; font: inherit; font-size: 12.5px; line-height: 19px; cursor: pointer; }
.hx-jobs-pf:hover { border-color: var(--ink-3); color: var(--ink); }
.hx-jobs-pf.on { background: var(--ink); border-color: var(--ink); color: var(--bg); }
.hx-jobs-tasknote, .hx-job-tasknote { display: inline-flex; align-items: center; font-size: 12.5px; line-height: 19px; color: var(--ink-2); background: var(--sunk); border: 1px solid var(--line); border-radius: 999px; padding: 4px 11px; margin: 8px 0; }
.hx-jobs-alert, .hx-job-alert { margin: 10px 0; padding: 9px 12px; border: 1px solid color-mix(in srgb, var(--hx-jobs-urgent) 35%, var(--line)); border-radius: 10px; background: color-mix(in srgb, var(--hx-jobs-urgent) 8%, transparent); color: var(--ink); font-size: 13px; line-height: 1.45; }
.hx-jobs-loading, .hx-job-note { font-size: 13px; color: var(--ink-3); margin: 12px 0; }
.hx-jobs-empty, .hx-job-pane-note { font-size: 13px; line-height: 1.5; color: var(--ink-3); margin: 12px 0; max-width: 620px; }

.hx-jobs-rows { display: flex; flex-direction: column; min-width: 0; }
.hx-jrow { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 14px; align-items: center; padding: 4px 6px 4px 0; border-bottom: 1px solid var(--line); border-radius: 10px; min-width: 0; }
.hx-jrow:hover { background: var(--paper); }
.hx-jrow-main { display: grid; grid-template-columns: minmax(0, 190px) minmax(0, 1fr); gap: 0 14px; padding: 9px 10px; border: 0; border-radius: 9px; background: none; color: var(--ink); font: inherit; text-align: left; min-width: 0; cursor: pointer; }
span.hx-jrow-main { cursor: default; }
.hx-jrow-co { font-size: 14px; font-weight: 600; line-height: 1.35; color: var(--ink); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hx-jrow-role { font-size: 14px; line-height: 1.35; color: var(--ink); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hx-jrow-quiet { grid-column: 2; font-size: 12px; line-height: 1.4; color: var(--ink-3); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hx-jrow-side { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; min-width: 0; max-width: 250px; }
.hx-jrow-flags { display: flex; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
.hx-jrow-answer { font-size: 12.5px; line-height: 1.4; color: var(--ink-2); max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hx-job-flag { display: inline-flex; align-items: center; font-size: 11px; font-weight: 600; line-height: 16px; padding: 1px 8px; border-radius: 999px; background: var(--sunk); color: var(--ink-2); white-space: nowrap; }
.hx-job-flag.is-hot { background: color-mix(in srgb, var(--hx-jobs-urgent) 12%, transparent); color: var(--hx-jobs-urgent); }
.hx-jrow-acts { display: flex; gap: 6px; align-items: center; justify-content: flex-end; flex-wrap: wrap; opacity: 0; transition: opacity .12s ease; }
.hx-jrow:hover .hx-jrow-acts, .hx-jrow:focus-within .hx-jrow-acts, .hx-jrow.is-busy .hx-jrow-acts { opacity: 1; }
.hx-jrow-acts .btn { padding: 4px 11px; font-size: 12.5px; line-height: 18px; white-space: nowrap; }
@media (hover: none) { .hx-jrow-acts { opacity: 1; } }

/* ---------- A job: the header, the track, the standing line and the facts ---------- */
.hx-job { width: 100%; max-width: 1200px; margin: 0 auto; padding: 18px clamp(18px, 3.4vw, 56px) 48px; }
.hx-job-back { display: inline-flex; align-items: center; gap: 4px; border: 0; border-radius: 7px; background: none; color: var(--ink-3); font: inherit; font-size: 13px; line-height: 20px; padding: 3px 7px 3px 3px; margin: 0 0 8px -3px; cursor: pointer; }
.hx-job-back:hover { color: var(--ink); background: var(--sunk); }
.hx-job-error { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.hx-job-layout { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 28px; align-items: start; min-width: 0; }
.hx-job-main { min-width: 0; }
.hx-job-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.hx-job-head-main { min-width: 0; }
.hx-job-co { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; font-size: 13px; line-height: 1.4; color: var(--ink-3); min-width: 0; }
.hx-job-co-name { color: var(--ink-2); font-weight: 500; }
.hx-job-sep { color: var(--ink-3); }
.hx-job-path { color: var(--blue-text); }
.hx-job-title { margin: 4px 0 12px; font-size: 22px; font-weight: 600; line-height: 1.25; color: var(--ink); overflow-wrap: anywhere; }
.hx-job-ext { display: inline-flex; align-items: center; gap: 5px; flex: none; border-radius: 7px; padding: 4px 7px; color: var(--blue-text); font-size: 12.5px; line-height: 18px; text-decoration: none; }
.hx-job-ext:hover { background: var(--sunk); text-decoration: underline; }
.hx-job-track { list-style: none; display: flex; gap: 4px; padding: 0; margin: 0 0 14px; overflow-x: auto; scrollbar-width: none; }
.hx-job-track li { flex: 1 1 0; min-width: 56px; padding-top: 8px; border-top: 3px solid var(--line); font-size: 11.5px; line-height: 1.35; color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hx-job-track li.is-done { border-top-color: color-mix(in srgb, var(--accent) 55%, var(--line)); color: var(--ink-2); }
.hx-job-track li.is-now { border-top-color: var(--accent); color: var(--ink); font-weight: 600; }
.hx-job-ended { display: flex; align-items: center; flex-wrap: wrap; margin: 0 0 12px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--sunk); color: var(--ink-2); font-size: 13px; line-height: 1.45; }
.hx-job-standing { background: var(--paper); border: 1px solid var(--line); border-radius: 14px; padding: 13px 15px; margin: 0 0 14px; }
.hx-job-state { margin: 0; font-size: 14.5px; line-height: 1.5; color: var(--ink); }
.hx-job-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(124px, 1fr)); gap: 8px; margin: 0 0 15px; }
.hx-job-fact { min-width: 0; padding: 8px 11px; border-radius: 10px; background: var(--sunk); }
.hx-job-fact small { display: block; margin-bottom: 2px; font-size: 11px; line-height: 1.35; color: var(--ink-3); }
.hx-job-fact b { display: block; font-size: 13.5px; font-weight: 500; line-height: 1.35; color: var(--ink); overflow-wrap: anywhere; }

.hx-job-tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--line); margin: 0 0 14px; overflow-x: auto; scrollbar-width: none; min-width: 0; }
.hx-job-tab { display: inline-flex; align-items: center; gap: 6px; flex: none; padding: 8px 12px; border: 0; border-bottom: 2px solid transparent; margin-bottom: -1px; background: none; color: var(--ink-3); font: inherit; font-size: 13.5px; line-height: 20px; white-space: nowrap; cursor: pointer; }
.hx-job-tab:hover { color: var(--ink); }
.hx-job-tab.on { color: var(--ink); border-bottom-color: var(--accent); font-weight: 500; }
.hx-job-tab-n { font-family: var(--mono, ui-monospace, monospace); font-size: 11px; font-weight: 400; color: var(--ink-3); font-variant-numeric: tabular-nums; }
.hx-job-pane { min-width: 0; }

/* Overview */
.hx-job-view { font-size: 14px; line-height: 1.6; color: var(--ink-2); max-width: 760px; }
.hx-job .hx-md { font-size: 14px; line-height: 1.6; color: var(--ink-2); }
.hx-job .hx-md-p { margin: 0 0 12px; }
.hx-job .hx-md-p:last-child, .hx-job .hx-md-list:last-child { margin-bottom: 0; }
.hx-job .hx-md-heading { font-size: 15px; font-weight: 600; line-height: 1.35; color: var(--ink); margin: 16px 0 7px; }
.hx-job .hx-md-heading:first-child { margin-top: 0; }
.hx-job .hx-md strong { font-weight: 600; color: var(--ink); }
.hx-job-notchecked { max-width: 720px; }
.hx-job-lead { margin: 0 0 4px; font-size: 15px; font-weight: 600; color: var(--ink); }
.hx-job-acts { display: flex; gap: 7px; flex-wrap: wrap; align-items: center; margin-top: 10px; }
.hx-job .btn { padding: 6px 13px; font-size: 13px; line-height: 18px; }
.hx-job .btn.primary { color: var(--dsw-alias-label-on-color); }
.hx-job-summary { max-width: 720px; }
.hx-job-summary-text { margin: 0; font-size: 14px; line-height: 1.55; color: var(--ink-2); }
.hx-job-fold { margin-top: 18px; padding-top: 12px; border-top: 1px solid var(--line); }
.hx-job-fold > summary, .hx-job-record > summary { list-style: none; cursor: pointer; color: var(--ink-2); font-size: 13px; line-height: 1.4; display: inline-flex; align-items: center; gap: 6px; }
.hx-job-fold > summary::-webkit-details-marker, .hx-job-record > summary::-webkit-details-marker, .hx-job-paper > summary::-webkit-details-marker { display: none; }
.hx-job-fold > summary::before, .hx-job-record > summary::before, .hx-job-paper > summary::before { content: '\u203A'; color: var(--ink-3); display: inline-block; transition: transform .12s ease; }
.hx-job-fold[open] > summary::before, .hx-job-record[open] > summary::before, .hx-job-paper[open] > summary::before { transform: rotate(90deg); }
.hx-job-fold > summary:hover, .hx-job-record > summary:hover { color: var(--ink); }
.hx-job-fold-body { margin-top: 10px; }
.hx-job-fold-body .hx-md { max-width: 760px; }

/* How Hax checked it */
.hx-job-checked-by { margin: 0 0 10px; font-size: 12.5px; line-height: 1.45; color: var(--ink-3); }
.hx-job-chain { list-style: none; padding: 0; margin: 0 0 14px; }
.hx-job-step { position: relative; display: flex; gap: 12px; padding: 8px 0; }
.hx-job-step:not(:last-child)::after { content: ''; position: absolute; left: 10px; top: 30px; bottom: -8px; width: 1px; background: var(--line); }
.hx-job-symbol { position: relative; z-index: 1; flex: none; width: 21px; height: 21px; border-radius: 50%; display: grid; place-items: center; border: 1px solid var(--line); background: var(--sunk); color: var(--ink-3); font-size: 11px; font-weight: 700; line-height: 1; }
.hx-job-step-body { flex: 1; min-width: 0; }
.hx-job-step-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.hx-job-step-label { font-size: 14px; font-weight: 500; line-height: 1.4; color: var(--ink); }
.hx-job-step-res { font-size: 11.5px; font-weight: 600; line-height: 1.4; color: var(--ink-3); }
.hx-job-step-detail { display: block; margin-top: 1px; font-size: 13px; line-height: 1.5; color: var(--ink-2); overflow-wrap: anywhere; }
.hx-job-step-meta { margin-top: 2px; font-size: 11.5px; line-height: 1.4; color: var(--ink-3); }
.hx-job-step.is-pass .hx-job-symbol { border-color: transparent; background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 16%, var(--paper)); color: var(--dsw-alias-state-success-primary); }
.hx-job-step.is-pass .hx-job-step-res { color: var(--dsw-alias-state-success-primary); }
.hx-job-step.is-fail .hx-job-symbol { border-color: transparent; background: var(--hx-jobs-urgent); color: var(--paper); }
.hx-job-step.is-fail .hx-job-step-label, .hx-job-step.is-fail .hx-job-step-res { color: var(--hx-jobs-urgent); }
.hx-job-step.is-warn .hx-job-symbol, .hx-job-step.is-wait .hx-job-symbol { border-color: var(--ink-3); background: var(--sunk); color: var(--ink); }
.hx-job-step.is-todo .hx-job-step-label, .hx-job-step.is-skip .hx-job-step-label { color: var(--ink-3); font-weight: 400; }
.hx-job-gates { list-style: none; padding: 0; margin: 8px 0 0; display: grid; gap: 4px; }
.hx-job-gate { display: flex; align-items: baseline; gap: 7px; flex-wrap: wrap; font-size: 12.5px; line-height: 1.45; color: var(--ink-2); }
.hx-job-gate.is-fail { color: var(--hx-jobs-urgent); }
.hx-job-gate-name { font-weight: 500; }
.hx-job-gate-res { font-size: 11.5px; font-weight: 600; }
.hx-job-gate-detail { color: var(--ink-3); overflow-wrap: anywhere; }
.hx-job-gate.is-fail .hx-job-gate-detail { color: var(--hx-jobs-urgent); }
.hx-job-contested { display: inline-block; margin: 6px 0 0; padding: 5px 8px; border-radius: 8px; background: var(--sunk); color: var(--ink-2); font-size: 12.5px; line-height: 1.45; overflow-wrap: anywhere; }
.hx-job-contested b { font-weight: 600; color: var(--ink); }
.hx-job-step-acts { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
.hx-job-record { display: inline-block; }
.hx-job-record-pre { margin: 8px 0 0; padding: 10px 12px; max-height: 260px; overflow: auto; border: 1px dashed var(--line); border-radius: 10px; background: var(--paper); color: var(--ink-2); font-family: var(--mono, ui-monospace, monospace); font-size: 11.5px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.hx-job-contest { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 9px; }
.hx-job-contest input, .hx-job-contest select { border: 1px solid var(--line); border-radius: 8px; background: var(--paper); color: var(--ink); padding: 6px 9px; font: inherit; font-size: 13px; line-height: 18px; min-width: 0; outline: none; }
.hx-job-contest input { flex: 1 1 200px; }
.hx-job-contest input::placeholder { color: var(--ink-3); }
.hx-job-contest input:focus, .hx-job-contest select:focus { border-color: var(--accent); }

/* What goes out */
.hx-job-paper { border: 1px solid var(--line); border-radius: 12px; background: var(--paper); margin: 0 0 8px; overflow: hidden; }
.hx-job-paper > summary { display: flex; align-items: baseline; gap: 10px; min-width: 0; padding: 11px 14px; list-style: none; cursor: pointer; }
.hx-job-paper > summary:hover { background: var(--sunk); }
.hx-job-paper-title { font-size: 14px; font-weight: 500; color: var(--ink); }
.hx-job-paper-file { font-family: var(--mono, ui-monospace, monospace); font-size: 11px; color: var(--ink-3); }
.hx-job-paper[open] > summary { border-bottom: 1px solid var(--line); }
.hx-job-paper-body { padding: 12px 14px 14px; }
.hx-job-sub { margin: 20px 0 8px; font-size: 11px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-3); }
.hx-job-claims { list-style: none; padding: 0; margin: 8px 0 0; display: flex; flex-direction: column; gap: 4px; }
.hx-job-claim { display: flex; align-items: baseline; gap: 8px; min-width: 0; font-size: 12.5px; line-height: 1.45; color: var(--ink-2); }
.hx-job-claim code { padding: 1px 5px; border: 1px solid var(--line); border-radius: 5px; background: var(--sunk); font-family: var(--mono, ui-monospace, monospace); font-size: 11.5px; overflow-wrap: anywhere; }
.hx-job-claim-n { margin-left: auto; flex: none; font-family: var(--mono, ui-monospace, monospace); font-size: 11px; color: var(--ink-3); }
.hx-job-tablewrap { margin: 8px 0 12px; overflow-x: auto; border: 1px solid var(--line); border-radius: 10px; background: var(--paper); }
.hx-job-table { width: 100%; border-collapse: collapse; font-size: 13px; line-height: 1.45; }
.hx-job-table th, .hx-job-table td { padding: 8px 10px; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top; overflow-wrap: anywhere; }
.hx-job-table th { background: var(--sunk); color: var(--ink-2); font-size: 12px; font-weight: 600; }
.hx-job-table tr:last-child td { border-bottom: 0; }
.hx-job-table td.who { white-space: nowrap; color: var(--ink-2); }
.hx-job-table td.is-confirm { color: var(--ink); font-weight: 500; }
.hx-job-table td.is-you { color: var(--hx-jobs-urgent); font-weight: 600; }

/* Applying */
.hx-job-hint { margin: 8px 0 0; max-width: 640px; font-size: 12px; line-height: 1.5; color: var(--ink-3); }

/* After */
.hx-job-after-list { list-style: none; padding: 0; margin: 0 0 14px; }
.hx-job-after-item { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 10px; padding: 9px 0; border-bottom: 1px solid var(--line); }
.hx-job-after-item:last-child { border-bottom: 0; }
.hx-job-after-when { font-family: var(--mono, ui-monospace, monospace); font-size: 11.5px; line-height: 1.6; color: var(--ink-3); }
.hx-job-after-body { min-width: 0; }
.hx-job-after-kind { display: block; font-size: 13px; font-weight: 600; line-height: 1.4; color: var(--ink); }
.hx-job-after-text { margin: 1px 0 0; font-size: 13px; line-height: 1.5; color: var(--ink-2); overflow-wrap: anywhere; }
.hx-job-after-fields { display: grid; grid-template-columns: 92px minmax(0, 1fr); gap: 2px 10px; margin: 6px 0 0; font-size: 12.5px; line-height: 1.45; }
.hx-job-after-fields dt { color: var(--ink-3); }
.hx-job-after-fields dd { margin: 0; color: var(--ink-2); overflow-wrap: anywhere; }
.hx-job-people { display: flex; flex-direction: column; gap: 3px; margin: 0 0 12px; }
.hx-job-person { display: flex; align-items: center; gap: 8px; width: 100%; border: 0; border-radius: 9px; background: none; color: var(--ink); font: inherit; text-align: left; padding: 7px 8px; cursor: pointer; min-width: 0; }
.hx-job-person:hover { background: var(--sunk); }
.hx-job-person-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.hx-job-person-name { font-size: 13.5px; font-weight: 500; line-height: 1.35; color: var(--ink); overflow-wrap: anywhere; }
.hx-job-person-sub { font-size: 12px; line-height: 1.4; color: var(--ink-3); overflow-wrap: anywhere; }

/* Side rail */
.hx-job-side { min-width: 0; padding-left: 20px; border-left: 1px solid var(--line); }
.hx-job-side-box, .hx-job-people-box { margin: 0 0 18px; min-width: 0; }
.hx-job-side-head { margin: 0 0 8px; font-size: 11px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-3); }
.hx-job-side .hx-job-sub { margin-top: 0; }
.hx-job-side-note { margin: 0 0 7px; font-size: 12.5px; line-height: 1.5; color: var(--ink-3); }
.hx-job-side-link { border: 1px solid var(--line); border-radius: 999px; background: var(--paper); color: var(--ink-2); padding: 5px 11px; font: inherit; font-size: 12.5px; line-height: 18px; cursor: pointer; }
.hx-job-side-link:hover { color: var(--ink); background: var(--sunk); border-color: var(--ink-3); }
.hx-job-story { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 7px; }
.hx-job-story-item { display: flex; align-items: baseline; gap: 9px; min-width: 0; font-size: 13px; line-height: 1.45; color: var(--ink-2); }
.hx-job-story-when { flex: none; width: 46px; font-family: var(--mono, ui-monospace, monospace); font-size: 11px; color: var(--ink-3); }
.hx-job-story-text { min-width: 0; overflow-wrap: anywhere; }

/* Narrower windows: the side rail drops below the main column and the rows stack their parts. */
@media (max-width: 1180px) {
  .hx-job-layout { grid-template-columns: minmax(0, 1fr); gap: 20px; }
  .hx-job-side { padding-left: 0; padding-top: 16px; border-left: 0; border-top: 1px solid var(--line); }
}
@media (max-width: 1060px) {
  .hx-jrow { grid-template-columns: minmax(0, 1fr); gap: 4px; }
  .hx-jrow-main { grid-template-columns: minmax(0, 1fr); gap: 1px; }
  .hx-jrow-quiet { grid-column: 1; }
  .hx-jrow-side { align-items: flex-start; max-width: none; margin: 0 10px; }
  .hx-jrow-answer { max-width: none; }
  .hx-jrow-flags { justify-content: flex-start; }
  .hx-jrow-acts { opacity: 1; margin: 0 10px 8px; justify-content: flex-start; }
  .hx-job-cards { grid-template-columns: repeat(auto-fit, minmax(124px, 1fr)); }
}
@media (max-width: 640px) {
  .hx-job-track li { min-width: 48px; font-size: 11px; }
  .hx-job-title { font-size: 19px; }
}
@media (prefers-reduced-motion: reduce) {
  .hx-jrow-acts { transition: none; }
  .hx-job-fold > summary::before, .hx-job-record > summary::before, .hx-job-paper > summary::before { transition: none; }
}
`;
  }
});

// app/run.css
var require_run = __commonJS({
  "app/run.css"(exports, module2) {
    module2.exports = "/* Plan 032 H2: a run you can read in DSH's own conversation. Tokens only for text, lines, surfaces, hover and the\n   business, success, error and idle states; the one literal colour is the urgent pair, in light and dark. These\n   rules cover the run header, the tool rows in the person's words and the run receipt. Loaded once by the\n   conversation header (Place.jsx), so the tool rows and receipt share the same sheet. */\n\n.hx-run-head {\n  display: inline-flex;\n  align-items: center;\n  gap: 8px;\n  min-width: 0;\n  max-width: 100%;\n  color: var(--dsw-alias-label-secondary);\n  font-size: 12px;\n  line-height: 20px;\n  white-space: nowrap;\n}\n.hx-run-status { display: inline-flex; align-items: center; gap: 6px; flex: none; }\n.hx-run-dot {\n  width: 7px;\n  height: 7px;\n  flex: none;\n  border-radius: 50%;\n  background: var(--dsw-alias-state-idle-primary);\n}\n.hx-run-state { font-size: 12px; color: var(--dsw-alias-label-secondary); }\n.hx-run-head[data-state='running'] .hx-run-dot {\n  background: var(--dsw-alias-state-business-primary);\n  animation: hx-run-pulse 1.6s ease-in-out infinite;\n}\n.hx-run-head[data-state='running'] .hx-run-state { color: var(--dsw-alias-label-primary); }\n.hx-run-head[data-state='waiting'] .hx-run-dot { background: #d92d3a; }\n.hx-run-head[data-state='waiting'] .hx-run-state { color: #d92d3a; font-weight: 500; }\n.hx-run-head[data-theme='dark'][data-state='waiting'] .hx-run-dot { background: #f2555f; }\n.hx-run-head[data-theme='dark'][data-state='waiting'] .hx-run-state { color: #f2555f; }\n.hx-run-head[data-state='done'] .hx-run-dot { background: var(--dsw-alias-state-success-primary); }\n.hx-run-head[data-state='stopped'] .hx-run-dot { background: var(--dsw-alias-state-idle-primary); }\n.hx-run-name {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  color: var(--dsw-alias-label-primary);\n  font-weight: 500;\n}\n.hx-run-job {\n  display: inline-block;\n  min-width: 0;\n  max-width: 240px;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  border: 0;\n  border-radius: var(--dsw-radius-sm, 6px);\n  background: none;\n  padding: 2px 6px;\n  color: var(--dsw-alias-label-secondary);\n  font: inherit;\n  font-size: 12px;\n  line-height: 18px;\n  text-align: left;\n  cursor: pointer;\n}\n.hx-run-job:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }\n.hx-run-job:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }\n.hx-run-stop {\n  flex: none;\n  border: 1px solid var(--dsw-alias-border-l1);\n  border-radius: var(--dsw-radius-sm, 6px);\n  background: transparent;\n  padding: 2px 8px;\n  color: var(--dsw-alias-label-primary);\n  font: inherit;\n  font-size: 12px;\n  line-height: 16px;\n  cursor: pointer;\n}\n.hx-run-stop:hover { background: var(--dsw-alias-interactive-bg-hover); }\n.hx-run-stop:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }\n.hx-run-stop:disabled { opacity: 0.6; cursor: default; }\n.hx-run-error { flex: none; color: #d92d3a; font-size: 11.5px; }\n.hx-run-head[data-theme='dark'] .hx-run-error { color: #f2555f; }\n\n/* Tool rows sit beside DSH's own rows: the same 24px line, 16px leading, 6px gap and secondary type tier. */\n.hx-tool {\n  display: flex;\n  flex-direction: column;\n  min-width: 0;\n  color: var(--dsw-alias-label-tertiary);\n  font-size: var(--dsh-content-font-size-secondary, 13px);\n  line-height: calc(24px + var(--dsh-content-font-delta, 0px));\n}\n.hx-tool-row {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  width: 100%;\n  min-width: 0;\n  height: calc(24px + var(--dsh-content-font-delta, 0px));\n  margin: 0;\n  padding: 0;\n  border: 0;\n  border-radius: var(--dsw-radius-sm, 6px);\n  background: none;\n  color: inherit;\n  font: inherit;\n  font-size: var(--dsh-content-font-size-secondary, 13px);\n  line-height: calc(24px + var(--dsh-content-font-delta, 0px));\n  text-align: left;\n  cursor: pointer;\n}\n.hx-tool-row:hover { color: var(--dsw-alias-label-secondary); }\n.hx-tool-row[aria-expanded='true'] { color: var(--dsw-alias-label-secondary); }\n.hx-tool-row:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }\n.hx-tool-lead {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  flex: none;\n  width: calc(16px + var(--dsh-content-font-delta, 0px));\n  height: calc(16px + var(--dsh-content-font-delta, 0px));\n}\n.hx-tool-dot { width: 7px; height: 7px; flex: none; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); }\n.hx-tool[data-state='preparing'] .hx-tool-dot,\n.hx-tool[data-state='running'] .hx-tool-dot {\n  background: var(--dsw-alias-state-business-primary);\n  animation: hx-run-pulse 1.6s ease-in-out infinite;\n}\n.hx-tool[data-state='ok'] .hx-tool-dot { background: var(--dsw-alias-state-success-primary); }\n.hx-tool[data-state='error'] .hx-tool-dot { background: var(--dsw-alias-state-error-primary); }\n.hx-tool[data-state='stopped'] .hx-tool-dot { background: var(--dsw-alias-state-idle-primary); }\n.hx-tool-say {\n  flex: 0 1 auto;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.hx-tool-tag {\n  flex: none;\n  padding: 0 6px;\n  border: 1px solid var(--dsw-alias-border-l1);\n  border-radius: 999px;\n  color: var(--dsw-alias-label-tertiary);\n  font-size: 11px;\n  line-height: 16px;\n  white-space: nowrap;\n}\n.hx-tool-state {\n  flex: 0 1 auto;\n  min-width: 0;\n  max-width: 260px;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  color: var(--dsw-alias-label-tertiary);\n  font-size: 11.5px;\n  line-height: 16px;\n}\n.hx-tool[data-state='preparing'] .hx-tool-state,\n.hx-tool[data-state='running'] .hx-tool-state { color: var(--dsw-alias-label-secondary); }\n.hx-tool[data-state='error'] .hx-tool-state { color: var(--dsw-alias-state-error-primary); }\n.hx-tool[data-state='stopped'] .hx-tool-state { color: var(--dsw-alias-label-tertiary); }\n.hx-tool-chev {\n  flex: none;\n  margin-left: auto;\n  display: inline-block;\n  color: var(--dsw-alias-label-caption);\n  font-size: 13px;\n  line-height: 1;\n  transition: transform 120ms ease;\n}\n.hx-tool-row[aria-expanded='true'] .hx-tool-chev { transform: rotate(90deg); }\n\n.hx-tool-body {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  min-width: 0;\n  margin: 4px 0 8px calc(16px + var(--dsh-content-font-delta, 0px) + 6px);\n  padding: 10px 12px;\n  border: 0.5px solid var(--dsw-alias-border-l1);\n  border-radius: var(--dsw-radius-lg, 10px);\n  background: var(--dsw-alias-bg-layer-1);\n}\n.hx-tool-sec { display: flex; flex-direction: column; gap: 4px; min-width: 0; }\n.hx-tool-label {\n  color: var(--dsw-alias-label-caption);\n  font-size: 11px;\n  font-weight: 600;\n  line-height: 16px;\n  letter-spacing: 0.04em;\n  text-transform: uppercase;\n}\n.hx-tool-pre {\n  margin: 0;\n  max-height: 220px;\n  overflow: auto;\n  padding: 8px 10px;\n  border-radius: var(--dsw-radius-md, 6px);\n  background: var(--dsw-alias-markdown-code-block, var(--dsw-alias-bg-layer-2));\n  color: var(--dsw-alias-label-secondary);\n  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace);\n  font-size: 12px;\n  line-height: 1.45;\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n}\n.hx-tool-inspect {\n  align-self: flex-start;\n  border: 0;\n  border-radius: var(--dsw-radius-sm, 6px);\n  background: none;\n  padding: 2px 4px;\n  color: var(--dsw-alias-state-business-primary);\n  font: inherit;\n  font-size: 12px;\n  font-weight: 600;\n  line-height: 18px;\n  cursor: pointer;\n}\n.hx-tool-inspect:hover { background: var(--dsw-alias-interactive-bg-hover); text-decoration: underline; }\n.hx-tool-inspect:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }\n\n/* The run receipt under the run's last turn: what changed, and what is waiting. */\n.hx-receipt {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  min-width: 0;\n  margin: 8px 0 2px;\n  padding: 10px 12px;\n  border: 0.5px solid var(--dsw-alias-border-l1);\n  border-radius: var(--dsw-radius-lg, 10px);\n  background: var(--dsw-alias-bg-layer-1);\n  color: var(--dsw-alias-label-primary);\n  font-size: 13px;\n  line-height: 1.5;\n}\n.hx-receipt-sec { display: flex; flex-direction: column; gap: 4px; min-width: 0; }\n.hx-receipt-title {\n  margin: 0;\n  color: var(--dsw-alias-label-tertiary);\n  font-size: 11px;\n  font-weight: 600;\n  line-height: 16px;\n  letter-spacing: 0.04em;\n  text-transform: uppercase;\n}\n.hx-receipt-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }\n.hx-receipt-line,\n.hx-receipt-wait {\n  display: flex;\n  align-items: baseline;\n  justify-content: space-between;\n  gap: 10px;\n  min-width: 0;\n}\n.hx-receipt-say { min-width: 0; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }\n.hx-receipt-btn {\n  flex: none;\n  border: 0;\n  border-radius: var(--dsw-radius-sm, 6px);\n  background: none;\n  padding: 2px 6px;\n  color: var(--dsw-alias-state-business-primary);\n  font: inherit;\n  font-size: 12px;\n  font-weight: 600;\n  line-height: 18px;\n  cursor: pointer;\n}\n.hx-receipt-btn:hover { background: var(--dsw-alias-interactive-bg-hover); text-decoration: underline; }\n.hx-receipt-btn:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }\n.hx-receipt-hint {\n  flex: none;\n  color: var(--dsw-alias-label-tertiary);\n  font-size: 12px;\n  line-height: 18px;\n  white-space: nowrap;\n}\n\n@keyframes hx-run-pulse {\n  0%, 100% { opacity: 1; }\n  50% { opacity: 0.45; }\n}\n\n@media (prefers-reduced-motion: reduce) {\n  .hx-run-dot,\n  .hx-tool-dot,\n  .hx-tool-chev { animation: none; transition: none; }\n}\n";
  }
});

// app/morning.css
var require_morning = __commonJS({
  "app/morning.css"(exports, module2) {
    module2.exports = "/* Plan 032 S3: the morning row inside DSH's conversation column. Tokens only; the urgent pair is the one literal\n   colour, matching For you. Hax blue is the business primary token. */\n.hx-morning {\n  --hx-ink: var(--dsw-alias-label-primary);\n  --hx-ink-2: var(--dsw-alias-label-secondary);\n  --hx-ink-3: var(--dsw-alias-label-tertiary);\n  --hx-line: var(--dsw-alias-border-l1);\n  --hx-line-2: var(--dsw-alias-border-l2);\n  --hx-surface: var(--dsw-alias-bg-layer-1);\n  --hx-sunk: var(--dsw-alias-bg-layer-2);\n  --hx-hover: var(--dsw-alias-interactive-bg-hover);\n  --hx-accent: var(--dsw-alias-state-business-primary);\n  --hx-done: var(--dsw-alias-state-success-primary);\n  --hx-urgent: #d92d3a;\n  box-sizing: border-box;\n  min-width: 0;\n  width: 100%;\n  margin: 4px 0;\n  padding: 14px 16px;\n  border: 1px solid var(--hx-line);\n  border-radius: 12px;\n  background: var(--hx-surface);\n  color: var(--hx-ink);\n  font-size: 13px;\n  line-height: 1.5;\n}\n.hx-morning[data-theme='dark'] { --hx-urgent: #f2555f; }\n.hx-morning * { box-sizing: border-box; }\n.hx-morning-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap; }\n.hx-morning-head h3 { margin: 0; font-size: 14px; font-weight: 600; color: var(--hx-ink); }\n.hx-morning-head time { color: var(--hx-ink-3); font-size: 12px; font-variant-numeric: tabular-nums; }\n.hx-morning-text { margin: 8px 0 0; color: var(--hx-ink); font-size: 13.5px; line-height: 1.55; }\n.hx-morning-sec { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--hx-line); }\n.hx-morning-sec > h4 { margin: 0 0 6px; font-size: 12px; font-weight: 600; color: var(--hx-ink-2); }\n.hx-morning-counts { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 0; padding: 0; }\n.hx-morning-counts div { display: flex; align-items: baseline; gap: 5px; }\n.hx-morning-counts dt { color: var(--hx-ink-3); font-size: 12px; }\n.hx-morning-counts dd { margin: 0; color: var(--hx-ink); font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; }\n.hx-morning-list { list-style: none; margin: 6px 0 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }\n.hx-morning-list li { display: flex; align-items: baseline; gap: 8px; min-width: 0; }\n.hx-morning-kind { flex: none; color: var(--hx-ink-3); font-size: 11px; font-weight: 600; letter-spacing: .02em; text-transform: uppercase; }\n.hx-morning-reply, .hx-morning-did-text { min-width: 0; color: var(--hx-ink-2); overflow-wrap: anywhere; }\n.hx-morning-fold { display: inline-flex; align-items: center; gap: 5px; border: 0; background: none; padding: 2px 4px; margin: -2px -4px 2px; border-radius: 6px; color: var(--hx-ink-2); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }\n.hx-morning-fold:hover { color: var(--hx-ink); background: var(--hx-hover); }\n.hx-morning-fold-mark { color: var(--hx-ink-3); font-size: 10px; }\n.hx-morning-need { align-items: baseline; justify-content: space-between; gap: 10px; }\n.hx-morning-need-title { min-width: 0; color: var(--hx-ink); overflow-wrap: anywhere; }\n.hx-morning-link { flex: none; border: 0; background: none; padding: 2px 5px; border-radius: 6px; color: var(--hx-accent); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }\n.hx-morning-link:hover { background: var(--hx-hover); text-decoration: underline; }\n.hx-morning-need.is-settled .hx-morning-need-title { color: var(--hx-ink-3); }\n.hx-morning-need-state { flex: none; color: var(--hx-done); font-size: 11.5px; font-weight: 600; white-space: nowrap; }\n.hx-morning-need-state.is-urgent { color: var(--hx-urgent); }\n.hx-morning-standing { display: flex; flex-wrap: wrap; gap: 6px 16px; }\n.hx-morning-standing span { color: var(--hx-ink-3); font-size: 12px; }\n.hx-morning-standing strong { color: var(--hx-ink); font-weight: 600; font-variant-numeric: tabular-nums; }\n.hx-morning-summary { margin: 10px 0 0; color: var(--hx-ink-3); font-size: 12px; line-height: 1.45; }\n.hx-morning-note, .hx-morning-error { margin: 8px 0 0; font-size: 12.5px; }\n.hx-morning-note { color: var(--hx-ink-3); }\n.hx-morning-error { color: var(--hx-urgent); }\n";
  }
});

// app/column.css
var require_column = __commonJS({
  "app/column.css"(exports, module2) {
    module2.exports = "/* Plan 032 H1: the column inside DSH's own sidebar. It uses only DSH theme tokens, so it reads like the rest of the\n   column in light and dark; Hax's mark is artwork and keeps its own colours. The one literal colour is urgent red\n   (#d92d3a light, #f2555f dark), never blue and never orange. Drawn by Column, which the column always shows. */\n.hxc-column { flex: none; max-height: 100cqh; min-height: 0; display: flex; flex-direction: column; gap: 2px; overflow-y: auto; padding-bottom: 8px; box-sizing: border-box; }\n.hxc-column.rail { flex: 1; max-height: none; align-items: center; gap: 12px; overflow: visible; padding-bottom: 0; }\n.hxc-icon { display: inline-grid; place-items: center; color: inherit; }\n.hxc-mark { display: inline-grid; place-items: center; --accent: #1c9ce5; --mark: #1b1b1b; --mark-edge: #000; --mark-dots: #3a3a3a; }\n.hxc-name { font-size: 15px; letter-spacing: -0.01em; color: var(--dsw-alias-label-primary); font-weight: 500; }\n.hxc-name b { font-weight: 700; }\n.hxc-ellipsis { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n\n/* Places: the same 32px row geometry as DSH's own navigation rows. */\n.hxc-row { display: flex; align-items: center; gap: var(--dsh-sidebar-label-gap, 6px); width: 100%; min-height: 32px; margin: 0; padding: 5px calc(var(--dsh-sidebar-row-padding, 12px) - var(--dsh-sidebar-paint-inset, 3px)); box-sizing: border-box; border: none; border-inline: var(--dsh-sidebar-paint-inset, 3px) solid transparent; border-radius: 8px; background: transparent; background-clip: padding-box; color: var(--dsw-alias-label-primary); font: inherit; font-size: 14px; line-height: 22px; text-align: left; cursor: pointer; }\n.hxc-row:hover, .hxc-row.active { background-color: var(--dsw-alias-interactive-bg-hover); }\n.hxc-row:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: -2px; }\n.hxc-row-icon { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 20px; color: var(--dsw-alias-label-secondary); }\n.hxc-row.active .hxc-row-icon { color: var(--dsw-alias-label-primary); }\n.hxc-row-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.hxc-column.rail .hxc-row { width: 36px; height: 36px; min-height: 36px; padding: 0; justify-content: center; border-inline: 0; background-clip: border-box; }\n\n/* At work: its heading, groups and session rows. */\n.hxc-work { display: flex; flex-direction: column; gap: 2px; margin: 4px 0 8px; }\n.hxc-section-title { padding: 6px calc(var(--dsh-sidebar-row-padding, 12px) - var(--dsh-sidebar-paint-inset, 3px)) 3px; font-size: 11px; font-weight: 600; line-height: 16px; letter-spacing: 0.04em; text-transform: uppercase; color: var(--dsw-alias-label-tertiary); }\n.hxc-group-title { padding: 6px calc(var(--dsh-sidebar-row-padding, 12px) - var(--dsh-sidebar-paint-inset, 3px)) 2px; font-size: 11px; font-weight: 500; line-height: 16px; color: var(--dsw-alias-label-tertiary); }\n.hxc-work-row { display: flex; align-items: center; gap: 7px; width: 100%; min-height: 30px; margin: 0; padding: 4px calc(var(--dsh-sidebar-row-padding, 12px) - var(--dsh-sidebar-paint-inset, 3px)); box-sizing: border-box; border: none; border-inline: var(--dsh-sidebar-paint-inset, 3px) solid transparent; border-radius: 8px; background: transparent; background-clip: padding-box; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 18px; text-align: left; cursor: pointer; }\n.hxc-work-row:hover, .hxc-work-row.current { background-color: var(--dsw-alias-interactive-bg-hover); }\n.hxc-work-row:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: -2px; }\n.hxc-work-dot { width: 7px; height: 7px; flex: none; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); }\n.hxc-work-dot.running { background: var(--dsw-alias-state-business-primary); }\n.hxc-work-dot.waiting { background: #d92d3a; }\n.hxc-work-dot.done { background: var(--dsw-alias-state-success-primary); }\n.hxc-work-dot.stopped { background: var(--dsw-alias-state-idle-primary); }\n.hxc-work-label { flex: 1; }\n.hxc-work-status { flex: none; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-tertiary); white-space: nowrap; }\n.hxc-work-status.waiting { color: #d92d3a; font-weight: 500; }\n.hxc-column[data-theme='dark'] .hxc-work-dot.waiting { background: #f2555f; }\n.hxc-column[data-theme='dark'] .hxc-work-status.waiting { color: #f2555f; }\n.hxc-showall { align-self: flex-start; margin: 2px 0 2px calc(var(--dsh-sidebar-row-padding, 12px) - var(--dsh-sidebar-paint-inset, 3px)); padding: 3px 4px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; line-height: 16px; cursor: pointer; }\n.hxc-showall:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); }\n.hxc-showall:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: -2px; }\n.hxc-empty { margin: 2px 0 4px; padding: 2px calc(var(--dsh-sidebar-row-padding, 12px) - var(--dsh-sidebar-paint-inset, 3px)); color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 17px; }\n\n/* The foot. */\n.hxc-trailing { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; color: var(--dsw-alias-label-tertiary); white-space: nowrap; }\n.hxc-live { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-state-success-primary); }\n.hxc-foot { display: flex; align-items: center; gap: 4px; padding: 6px var(--dsh-sidebar-inline-padding, 8px); }\n.hxc-foot.rail { justify-content: center; padding: 6px 0; }\n.hxc-person { flex: 1; min-width: 0; display: flex; align-items: center; gap: var(--dsh-sidebar-label-gap, 6px); border: 0; background: none; color: var(--dsw-alias-label-primary); padding: 4px calc(var(--dsh-sidebar-row-padding, 12px) - 4px); border-radius: 8px; cursor: pointer; font: inherit; font-size: 13px; text-align: left; }\n.hxc-foot.rail .hxc-person { flex: none; padding: 4px; }\n.hxc-person:hover, .hxc-theme:hover { background: var(--dsw-alias-interactive-bg-hover); }\n.hxc-person:focus-visible, .hxc-theme:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: -2px; }\n.hxc-person-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.hxc-avatar { width: 24px; height: 24px; flex: none; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 600; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); border: 1px solid var(--dsw-alias-border-l2); }\n.hxc-theme { width: 30px; height: 30px; flex: none; border: 0; background: none; color: var(--dsw-alias-label-tertiary); border-radius: 8px; display: grid; place-items: center; cursor: pointer; }\n";
  }
});

// app/entry.jsx
var entry_exports = {};
__export(entry_exports, {
  apply: () => apply,
  default: () => entry_default,
  inject: () => inject,
  shape: () => shape
});
module.exports = __toCommonJS(entry_exports);
var import_react23 = __toESM(require("react"), 1);

// app/AppRoot.jsx
var import_react16 = __toESM(require("react"), 1);

// app/sessions.js
var same = (a, b) => String(a ?? "").replace(/\/+$/, "") === String(b ?? "").replace(/\/+$/, "");
function appWorkspace(items, path) {
  return (items ?? []).find((w) => same(w.path, path) || same(w.folder, path) || same(w.cwd, path)) ?? null;
}
function chatRows({ list, workspaces, statuses, workspace }) {
  const ws = appWorkspace(workspaces?.items, workspace);
  if (!ws) return [];
  const archived = new Set(workspaces?.archivedSessionIds ?? []);
  const byId = list?.byId ?? {};
  const get = (id) => typeof statuses?.get === "function" ? statuses.get(id) : statuses?.[id];
  return (ws.sessionIds ?? []).map((id) => byId[id]).filter((s) => s && !s.blank && !archived.has(s.id)).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)).map((s) => {
    const st = get(s.id);
    const state2 = st?.pendingInteraction ? "waiting" : st?.running ?? s.running ? "running" : st?.completionUnread ? "unread" : "idle";
    return { id: s.id, title: (s.title ?? "").trim() || "Untitled", state: state2, updatedAt: s.updatedAt ?? 0, current: (s.retainedBy?.mainView ?? 0) > 0 };
  });
}
function mainViewSession(list, ws) {
  const ids = new Set(ws?.sessionIds ?? []);
  const byId = list?.byId ?? {};
  let best = null;
  for (const s of Object.values(byId)) {
    if (!s || (s.retainedBy?.mainView ?? 0) <= 0) continue;
    if (ids.size && !ids.has(s.id)) continue;
    if (!best || (s.updatedAt ?? 0) > (best.updatedAt ?? 0)) best = s;
  }
  return best?.id ?? null;
}

// app/Place.jsx
var import_react15 = __toESM(require("react"), 1);

// node_modules/react-router-dom/dist/index.js
var React2 = __toESM(require("react"));
var ReactDOM = __toESM(require("react-dom"));

// node_modules/react-router/dist/index.js
var React = __toESM(require("react"));

// node_modules/@remix-run/router/dist/router.js
function _extends() {
  return _extends = Object.assign ? Object.assign.bind() : function(n) {
    for (var e = 1; e < arguments.length; e++) {
      var t = arguments[e];
      for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]);
    }
    return n;
  }, _extends.apply(null, arguments);
}
var Action;
(function(Action3) {
  Action3["Pop"] = "POP";
  Action3["Push"] = "PUSH";
  Action3["Replace"] = "REPLACE";
})(Action || (Action = {}));
function createMemoryHistory(options) {
  if (options === void 0) {
    options = {};
  }
  let {
    initialEntries = ["/"],
    initialIndex,
    v5Compat = false
  } = options;
  let entries;
  entries = initialEntries.map((entry, index2) => createMemoryLocation(entry, typeof entry === "string" ? null : entry.state, index2 === 0 ? "default" : void 0));
  let index = clampIndex(initialIndex == null ? entries.length - 1 : initialIndex);
  let action = Action.Pop;
  let listener = null;
  function clampIndex(n) {
    return Math.min(Math.max(n, 0), entries.length - 1);
  }
  function getCurrentLocation() {
    return entries[index];
  }
  function createMemoryLocation(to, state2, key) {
    if (state2 === void 0) {
      state2 = null;
    }
    let location2 = createLocation(entries ? getCurrentLocation().pathname : "/", to, state2, key);
    warning(location2.pathname.charAt(0) === "/", "relative pathnames are not supported in memory history: " + JSON.stringify(to));
    return location2;
  }
  function createHref(to) {
    return typeof to === "string" ? to : createPath(to);
  }
  let history = {
    get index() {
      return index;
    },
    get action() {
      return action;
    },
    get location() {
      return getCurrentLocation();
    },
    createHref,
    createURL(to) {
      return new URL(createHref(to), "http://localhost");
    },
    encodeLocation(to) {
      let path = typeof to === "string" ? parsePath(to) : to;
      return {
        pathname: path.pathname || "",
        search: path.search || "",
        hash: path.hash || ""
      };
    },
    push(to, state2) {
      action = Action.Push;
      let nextLocation = createMemoryLocation(to, state2);
      index += 1;
      entries.splice(index, entries.length, nextLocation);
      if (v5Compat && listener) {
        listener({
          action,
          location: nextLocation,
          delta: 1
        });
      }
    },
    replace(to, state2) {
      action = Action.Replace;
      let nextLocation = createMemoryLocation(to, state2);
      entries[index] = nextLocation;
      if (v5Compat && listener) {
        listener({
          action,
          location: nextLocation,
          delta: 0
        });
      }
    },
    go(delta) {
      action = Action.Pop;
      let nextIndex = clampIndex(index + delta);
      let nextLocation = entries[nextIndex];
      index = nextIndex;
      if (listener) {
        listener({
          action,
          location: nextLocation,
          delta
        });
      }
    },
    listen(fn) {
      listener = fn;
      return () => {
        listener = null;
      };
    }
  };
  return history;
}
function invariant(value, message) {
  if (value === false || value === null || typeof value === "undefined") {
    throw new Error(message);
  }
}
function warning(cond, message) {
  if (!cond) {
    if (typeof console !== "undefined") console.warn(message);
    try {
      throw new Error(message);
    } catch (e) {
    }
  }
}
function createKey() {
  return Math.random().toString(36).substr(2, 8);
}
function createLocation(current, to, state2, key) {
  if (state2 === void 0) {
    state2 = null;
  }
  let location2 = _extends({
    pathname: typeof current === "string" ? current : current.pathname,
    search: "",
    hash: ""
  }, typeof to === "string" ? parsePath(to) : to, {
    state: state2,
    // TODO: This could be cleaned up.  push/replace should probably just take
    // full Locations now and avoid the need to run through this flow at all
    // But that's a pretty big refactor to the current test suite so going to
    // keep as is for the time being and just let any incoming keys take precedence
    key: to && to.key || key || createKey()
  });
  return location2;
}
function createPath(_ref) {
  let {
    pathname = "/",
    search = "",
    hash = ""
  } = _ref;
  if (search && search !== "?") pathname += search.charAt(0) === "?" ? search : "?" + search;
  if (hash && hash !== "#") pathname += hash.charAt(0) === "#" ? hash : "#" + hash;
  return pathname;
}
function parsePath(path) {
  let parsedPath = {};
  if (path) {
    let hashIndex = path.indexOf("#");
    if (hashIndex >= 0) {
      parsedPath.hash = path.substr(hashIndex);
      path = path.substr(0, hashIndex);
    }
    let searchIndex = path.indexOf("?");
    if (searchIndex >= 0) {
      parsedPath.search = path.substr(searchIndex);
      path = path.substr(0, searchIndex);
    }
    if (path) {
      parsedPath.pathname = path;
    }
  }
  return parsedPath;
}
var ResultType;
(function(ResultType2) {
  ResultType2["data"] = "data";
  ResultType2["deferred"] = "deferred";
  ResultType2["redirect"] = "redirect";
  ResultType2["error"] = "error";
})(ResultType || (ResultType = {}));
function matchRoutes(routes, locationArg, basename) {
  if (basename === void 0) {
    basename = "/";
  }
  return matchRoutesImpl(routes, locationArg, basename, false);
}
function matchRoutesImpl(routes, locationArg, basename, allowPartial) {
  let location2 = typeof locationArg === "string" ? parsePath(locationArg) : locationArg;
  let pathname = stripBasename(location2.pathname || "/", basename);
  if (pathname == null) {
    return null;
  }
  let branches = flattenRoutes(routes);
  rankRouteBranches(branches);
  let matches = null;
  let decoded = decodePath(pathname);
  for (let i = 0; matches == null && i < branches.length; ++i) {
    matches = matchRouteBranch(branches[i], decoded, allowPartial);
  }
  return matches;
}
function flattenRoutes(routes, branches, parentsMeta, parentPath) {
  if (branches === void 0) {
    branches = [];
  }
  if (parentsMeta === void 0) {
    parentsMeta = [];
  }
  if (parentPath === void 0) {
    parentPath = "";
  }
  let flattenRoute = (route, index, relativePath) => {
    let meta = {
      relativePath: relativePath === void 0 ? route.path || "" : relativePath,
      caseSensitive: route.caseSensitive === true,
      childrenIndex: index,
      route
    };
    if (meta.relativePath.startsWith("/")) {
      invariant(meta.relativePath.startsWith(parentPath), 'Absolute route path "' + meta.relativePath + '" nested under path ' + ('"' + parentPath + '" is not valid. An absolute child route path ') + "must start with the combined path of all its parent routes.");
      meta.relativePath = meta.relativePath.slice(parentPath.length);
    }
    let path = joinPaths([parentPath, meta.relativePath]);
    let routesMeta = parentsMeta.concat(meta);
    if (route.children && route.children.length > 0) {
      invariant(
        // Our types know better, but runtime JS may not!
        // @ts-expect-error
        route.index !== true,
        "Index routes must not have child routes. Please remove " + ('all child routes from route path "' + path + '".')
      );
      flattenRoutes(route.children, branches, routesMeta, path);
    }
    if (route.path == null && !route.index) {
      return;
    }
    branches.push({
      path,
      score: computeScore(path, route.index),
      routesMeta
    });
  };
  routes.forEach((route, index) => {
    var _route$path;
    if (route.path === "" || !((_route$path = route.path) != null && _route$path.includes("?"))) {
      flattenRoute(route, index);
    } else {
      for (let exploded of explodeOptionalSegments(route.path)) {
        flattenRoute(route, index, exploded);
      }
    }
  });
  return branches;
}
function explodeOptionalSegments(path) {
  let segments = path.split("/");
  if (segments.length === 0) return [];
  let [first2, ...rest] = segments;
  let isOptional = first2.endsWith("?");
  let required = first2.replace(/\?$/, "");
  if (rest.length === 0) {
    return isOptional ? [required, ""] : [required];
  }
  let restExploded = explodeOptionalSegments(rest.join("/"));
  let result = [];
  result.push(...restExploded.map((subpath) => subpath === "" ? required : [required, subpath].join("/")));
  if (isOptional) {
    result.push(...restExploded);
  }
  return result.map((exploded) => path.startsWith("/") && exploded === "" ? "/" : exploded);
}
function rankRouteBranches(branches) {
  branches.sort((a, b) => a.score !== b.score ? b.score - a.score : compareIndexes(a.routesMeta.map((meta) => meta.childrenIndex), b.routesMeta.map((meta) => meta.childrenIndex)));
}
var paramRe = /^:[\w-]+$/;
var dynamicSegmentValue = 3;
var indexRouteValue = 2;
var emptySegmentValue = 1;
var staticSegmentValue = 10;
var splatPenalty = -2;
var isSplat = (s) => s === "*";
function computeScore(path, index) {
  let segments = path.split("/");
  let initialScore = segments.length;
  if (segments.some(isSplat)) {
    initialScore += splatPenalty;
  }
  if (index) {
    initialScore += indexRouteValue;
  }
  return segments.filter((s) => !isSplat(s)).reduce((score, segment) => score + (paramRe.test(segment) ? dynamicSegmentValue : segment === "" ? emptySegmentValue : staticSegmentValue), initialScore);
}
function compareIndexes(a, b) {
  let siblings = a.length === b.length && a.slice(0, -1).every((n, i) => n === b[i]);
  return siblings ? (
    // If two routes are siblings, we should try to match the earlier sibling
    // first. This allows people to have fine-grained control over the matching
    // behavior by simply putting routes with identical paths in the order they
    // want them tried.
    a[a.length - 1] - b[b.length - 1]
  ) : (
    // Otherwise, it doesn't really make sense to rank non-siblings by index,
    // so they sort equally.
    0
  );
}
function matchRouteBranch(branch, pathname, allowPartial) {
  if (allowPartial === void 0) {
    allowPartial = false;
  }
  let {
    routesMeta
  } = branch;
  let matchedParams = {};
  let matchedPathname = "/";
  let matches = [];
  for (let i = 0; i < routesMeta.length; ++i) {
    let meta = routesMeta[i];
    let end = i === routesMeta.length - 1;
    let remainingPathname = matchedPathname === "/" ? pathname : pathname.slice(matchedPathname.length) || "/";
    let match = matchPath({
      path: meta.relativePath,
      caseSensitive: meta.caseSensitive,
      end
    }, remainingPathname);
    let route = meta.route;
    if (!match && end && allowPartial && !routesMeta[routesMeta.length - 1].route.index) {
      match = matchPath({
        path: meta.relativePath,
        caseSensitive: meta.caseSensitive,
        end: false
      }, remainingPathname);
    }
    if (!match) {
      return null;
    }
    Object.assign(matchedParams, match.params);
    matches.push({
      // TODO: Can this as be avoided?
      params: matchedParams,
      pathname: joinPaths([matchedPathname, match.pathname]),
      pathnameBase: normalizePathname(joinPaths([matchedPathname, match.pathnameBase])),
      route
    });
    if (match.pathnameBase !== "/") {
      matchedPathname = joinPaths([matchedPathname, match.pathnameBase]);
    }
  }
  return matches;
}
function matchPath(pattern, pathname) {
  if (typeof pattern === "string") {
    pattern = {
      path: pattern,
      caseSensitive: false,
      end: true
    };
  }
  let [matcher, compiledParams] = compilePath(pattern.path, pattern.caseSensitive, pattern.end);
  let match = pathname.match(matcher);
  if (!match) return null;
  let matchedPathname = match[0];
  let pathnameBase = matchedPathname.replace(/(.)\/+$/, "$1");
  let captureGroups = match.slice(1);
  let params = compiledParams.reduce((memo2, _ref, index) => {
    let {
      paramName,
      isOptional
    } = _ref;
    if (paramName === "*") {
      let splatValue = captureGroups[index] || "";
      pathnameBase = matchedPathname.slice(0, matchedPathname.length - splatValue.length).replace(/(.)\/+$/, "$1");
    }
    const value = captureGroups[index];
    if (isOptional && !value) {
      memo2[paramName] = void 0;
    } else {
      memo2[paramName] = (value || "").replace(/%2F/g, "/");
    }
    return memo2;
  }, {});
  return {
    params,
    pathname: matchedPathname,
    pathnameBase,
    pattern
  };
}
function compilePath(path, caseSensitive, end) {
  if (caseSensitive === void 0) {
    caseSensitive = false;
  }
  if (end === void 0) {
    end = true;
  }
  warning(path === "*" || !path.endsWith("*") || path.endsWith("/*"), 'Route path "' + path + '" will be treated as if it were ' + ('"' + path.replace(/\*$/, "/*") + '" because the `*` character must ') + "always follow a `/` in the pattern. To get rid of this warning, " + ('please change the route path to "' + path.replace(/\*$/, "/*") + '".'));
  let params = [];
  let regexpSource = "^" + path.replace(/\/*\*?$/, "").replace(/^\/*/, "/").replace(/[\\.*+^${}|()[\]]/g, "\\$&").replace(/\/:([\w-]+)(\?)?/g, (_, paramName, isOptional) => {
    params.push({
      paramName,
      isOptional: isOptional != null
    });
    return isOptional ? "/?([^\\/]+)?" : "/([^\\/]+)";
  });
  if (path.endsWith("*")) {
    params.push({
      paramName: "*"
    });
    regexpSource += path === "*" || path === "/*" ? "(.*)$" : "(?:\\/(.+)|\\/*)$";
  } else if (end) {
    regexpSource += "\\/*$";
  } else if (path !== "" && path !== "/") {
    regexpSource += "(?:(?=\\/|$))";
  } else ;
  let matcher = new RegExp(regexpSource, caseSensitive ? void 0 : "i");
  return [matcher, params];
}
function decodePath(value) {
  try {
    return value.split("/").map((v) => decodeURIComponent(v).replace(/\//g, "%2F")).join("/");
  } catch (error) {
    warning(false, 'The URL path "' + value + '" could not be decoded because it is is a malformed URL segment. This is probably due to a bad percent ' + ("encoding (" + error + ")."));
    return value;
  }
}
function stripBasename(pathname, basename) {
  if (basename === "/") return pathname;
  if (!pathname.toLowerCase().startsWith(basename.toLowerCase())) {
    return null;
  }
  let startIndex = basename.endsWith("/") ? basename.length - 1 : basename.length;
  let nextChar = pathname.charAt(startIndex);
  if (nextChar && nextChar !== "/") {
    return null;
  }
  return pathname.slice(startIndex) || "/";
}
function resolvePath(to, fromPathname) {
  if (fromPathname === void 0) {
    fromPathname = "/";
  }
  let {
    pathname: toPathname,
    search = "",
    hash = ""
  } = typeof to === "string" ? parsePath(to) : to;
  let pathname;
  if (toPathname) {
    toPathname = removeDoubleSlashes(toPathname);
    if (toPathname.startsWith("/")) {
      pathname = resolvePathname(toPathname.substring(1), "/");
    } else {
      pathname = resolvePathname(toPathname, fromPathname);
    }
  } else {
    pathname = fromPathname;
  }
  return {
    pathname,
    search: normalizeSearch(search),
    hash: normalizeHash(hash)
  };
}
function resolvePathname(relativePath, fromPathname) {
  let segments = fromPathname.replace(/\/+$/, "").split("/");
  let relativeSegments = relativePath.split("/");
  relativeSegments.forEach((segment) => {
    if (segment === "..") {
      if (segments.length > 1) segments.pop();
    } else if (segment !== ".") {
      segments.push(segment);
    }
  });
  return segments.length > 1 ? segments.join("/") : "/";
}
function getInvalidPathError(char, field, dest, path) {
  return "Cannot include a '" + char + "' character in a manually specified " + ("`to." + field + "` field [" + JSON.stringify(path) + "].  Please separate it out to the ") + ("`to." + dest + "` field. Alternatively you may provide the full path as ") + 'a string in <Link to="..."> and the router will parse it for you.';
}
function getPathContributingMatches(matches) {
  return matches.filter((match, index) => index === 0 || match.route.path && match.route.path.length > 0);
}
function getResolveToMatches(matches, v7_relativeSplatPath) {
  let pathMatches = getPathContributingMatches(matches);
  if (v7_relativeSplatPath) {
    return pathMatches.map((match, idx) => idx === pathMatches.length - 1 ? match.pathname : match.pathnameBase);
  }
  return pathMatches.map((match) => match.pathnameBase);
}
function resolveTo(toArg, routePathnames, locationPathname, isPathRelative) {
  if (isPathRelative === void 0) {
    isPathRelative = false;
  }
  let to;
  if (typeof toArg === "string") {
    to = parsePath(toArg);
  } else {
    to = _extends({}, toArg);
    invariant(!to.pathname || !to.pathname.includes("?"), getInvalidPathError("?", "pathname", "search", to));
    invariant(!to.pathname || !to.pathname.includes("#"), getInvalidPathError("#", "pathname", "hash", to));
    invariant(!to.search || !to.search.includes("#"), getInvalidPathError("#", "search", "hash", to));
  }
  let isEmptyPath = toArg === "" || to.pathname === "";
  let toPathname = isEmptyPath ? "/" : to.pathname;
  let from;
  if (toPathname == null) {
    from = locationPathname;
  } else {
    let routePathnameIndex = routePathnames.length - 1;
    if (!isPathRelative && toPathname.startsWith("..")) {
      let toSegments = toPathname.split("/");
      while (toSegments[0] === "..") {
        toSegments.shift();
        routePathnameIndex -= 1;
      }
      to.pathname = toSegments.join("/");
    }
    from = routePathnameIndex >= 0 ? routePathnames[routePathnameIndex] : "/";
  }
  let path = resolvePath(to, from);
  let hasExplicitTrailingSlash = toPathname && toPathname !== "/" && toPathname.endsWith("/");
  let hasCurrentTrailingSlash = (isEmptyPath || toPathname === ".") && locationPathname.endsWith("/");
  if (!path.pathname.endsWith("/") && (hasExplicitTrailingSlash || hasCurrentTrailingSlash)) {
    path.pathname += "/";
  }
  return path;
}
var removeDoubleSlashes = (path) => path.replace(/\/\/+/g, "/");
var joinPaths = (paths2) => removeDoubleSlashes(paths2.join("/"));
var normalizePathname = (pathname) => pathname.replace(/\/+$/, "").replace(/^\/*/, "/");
var normalizeSearch = (search) => !search || search === "?" ? "" : search.startsWith("?") ? search : "?" + search;
var normalizeHash = (hash) => !hash || hash === "#" ? "" : hash.startsWith("#") ? hash : "#" + hash;
function isRouteErrorResponse(error) {
  return error != null && typeof error.status === "number" && typeof error.statusText === "string" && typeof error.internal === "boolean" && "data" in error;
}
var validMutationMethodsArr = ["post", "put", "patch", "delete"];
var validMutationMethods = new Set(validMutationMethodsArr);
var validRequestMethodsArr = ["get", ...validMutationMethodsArr];
var validRequestMethods = new Set(validRequestMethodsArr);

// node_modules/react-router/dist/index.js
function _extends2() {
  return _extends2 = Object.assign ? Object.assign.bind() : function(n) {
    for (var e = 1; e < arguments.length; e++) {
      var t = arguments[e];
      for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]);
    }
    return n;
  }, _extends2.apply(null, arguments);
}
var DataRouterContext = /* @__PURE__ */ React.createContext(null);
if (false) {
  DataRouterContext.displayName = "DataRouter";
}
var DataRouterStateContext = /* @__PURE__ */ React.createContext(null);
if (false) {
  DataRouterStateContext.displayName = "DataRouterState";
}
if (false) {
  AwaitContext.displayName = "Await";
}
var NavigationContext = /* @__PURE__ */ React.createContext(null);
if (false) {
  NavigationContext.displayName = "Navigation";
}
var LocationContext = /* @__PURE__ */ React.createContext(null);
if (false) {
  LocationContext.displayName = "Location";
}
var RouteContext = /* @__PURE__ */ React.createContext({
  outlet: null,
  matches: [],
  isDataRoute: false
});
if (false) {
  RouteContext.displayName = "Route";
}
var RouteErrorContext = /* @__PURE__ */ React.createContext(null);
if (false) {
  RouteErrorContext.displayName = "RouteError";
}
function useHref(to, _temp) {
  let {
    relative
  } = _temp === void 0 ? {} : _temp;
  !useInRouterContext() ? false ? invariant(
    false,
    // TODO: This error is probably because they somehow have 2 versions of the
    // router loaded. We can help them understand how to avoid that.
    "useHref() may be used only in the context of a <Router> component."
  ) : invariant(false) : void 0;
  let {
    basename,
    navigator: navigator2
  } = React.useContext(NavigationContext);
  let {
    hash,
    pathname,
    search
  } = useResolvedPath(to, {
    relative
  });
  let joinedPathname = pathname;
  if (basename !== "/") {
    joinedPathname = pathname === "/" ? basename : joinPaths([basename, pathname]);
  }
  return navigator2.createHref({
    pathname: joinedPathname,
    search,
    hash
  });
}
function useInRouterContext() {
  return React.useContext(LocationContext) != null;
}
function useLocation() {
  !useInRouterContext() ? false ? invariant(
    false,
    // TODO: This error is probably because they somehow have 2 versions of the
    // router loaded. We can help them understand how to avoid that.
    "useLocation() may be used only in the context of a <Router> component."
  ) : invariant(false) : void 0;
  return React.useContext(LocationContext).location;
}
function useIsomorphicLayoutEffect(cb) {
  let isStatic = React.useContext(NavigationContext).static;
  if (!isStatic) {
    React.useLayoutEffect(cb);
  }
}
function useNavigate() {
  let {
    isDataRoute
  } = React.useContext(RouteContext);
  return isDataRoute ? useNavigateStable() : useNavigateUnstable();
}
function useNavigateUnstable() {
  !useInRouterContext() ? false ? invariant(
    false,
    // TODO: This error is probably because they somehow have 2 versions of the
    // router loaded. We can help them understand how to avoid that.
    "useNavigate() may be used only in the context of a <Router> component."
  ) : invariant(false) : void 0;
  let dataRouterContext = React.useContext(DataRouterContext);
  let {
    basename,
    future,
    navigator: navigator2
  } = React.useContext(NavigationContext);
  let {
    matches
  } = React.useContext(RouteContext);
  let {
    pathname: locationPathname
  } = useLocation();
  let routePathnamesJson = JSON.stringify(getResolveToMatches(matches, future.v7_relativeSplatPath));
  let activeRef = React.useRef(false);
  useIsomorphicLayoutEffect(() => {
    activeRef.current = true;
  });
  let navigate = React.useCallback(function(to, options) {
    if (options === void 0) {
      options = {};
    }
    false ? warning(activeRef.current, navigateEffectWarning) : void 0;
    if (!activeRef.current) return;
    if (typeof to === "number") {
      navigator2.go(to);
      return;
    }
    let path = resolveTo(to, JSON.parse(routePathnamesJson), locationPathname, options.relative === "path");
    if (dataRouterContext == null && basename !== "/") {
      path.pathname = path.pathname === "/" ? basename : joinPaths([basename, path.pathname]);
    }
    (!!options.replace ? navigator2.replace : navigator2.push)(path, options.state, options);
  }, [basename, navigator2, routePathnamesJson, locationPathname, dataRouterContext]);
  return navigate;
}
function useParams() {
  let {
    matches
  } = React.useContext(RouteContext);
  let routeMatch = matches[matches.length - 1];
  return routeMatch ? routeMatch.params : {};
}
function useResolvedPath(to, _temp2) {
  let {
    relative
  } = _temp2 === void 0 ? {} : _temp2;
  let {
    future
  } = React.useContext(NavigationContext);
  let {
    matches
  } = React.useContext(RouteContext);
  let {
    pathname: locationPathname
  } = useLocation();
  let routePathnamesJson = JSON.stringify(getResolveToMatches(matches, future.v7_relativeSplatPath));
  return React.useMemo(() => resolveTo(to, JSON.parse(routePathnamesJson), locationPathname, relative === "path"), [to, routePathnamesJson, locationPathname, relative]);
}
function useRoutes(routes, locationArg) {
  return useRoutesImpl(routes, locationArg);
}
function useRoutesImpl(routes, locationArg, dataRouterState, future) {
  !useInRouterContext() ? false ? invariant(
    false,
    // TODO: This error is probably because they somehow have 2 versions of the
    // router loaded. We can help them understand how to avoid that.
    "useRoutes() may be used only in the context of a <Router> component."
  ) : invariant(false) : void 0;
  let {
    navigator: navigator2
  } = React.useContext(NavigationContext);
  let {
    matches: parentMatches
  } = React.useContext(RouteContext);
  let routeMatch = parentMatches[parentMatches.length - 1];
  let parentParams = routeMatch ? routeMatch.params : {};
  let parentPathname = routeMatch ? routeMatch.pathname : "/";
  let parentPathnameBase = routeMatch ? routeMatch.pathnameBase : "/";
  let parentRoute = routeMatch && routeMatch.route;
  if (false) {
    let parentPath = parentRoute && parentRoute.path || "";
    warningOnce(parentPathname, !parentRoute || parentPath.endsWith("*"), "You rendered descendant <Routes> (or called `useRoutes()`) at " + ('"' + parentPathname + '" (under <Route path="' + parentPath + '">) but the ') + `parent route path has no trailing "*". This means if you navigate deeper, the parent won't match anymore and therefore the child routes will never render.

` + ('Please change the parent <Route path="' + parentPath + '"> to <Route ') + ('path="' + (parentPath === "/" ? "*" : parentPath + "/*") + '">.'));
  }
  let locationFromContext = useLocation();
  let location2;
  if (locationArg) {
    var _parsedLocationArg$pa;
    let parsedLocationArg = typeof locationArg === "string" ? parsePath(locationArg) : locationArg;
    !(parentPathnameBase === "/" || ((_parsedLocationArg$pa = parsedLocationArg.pathname) == null ? void 0 : _parsedLocationArg$pa.startsWith(parentPathnameBase))) ? false ? invariant(false, "When overriding the location using `<Routes location>` or `useRoutes(routes, location)`, the location pathname must begin with the portion of the URL pathname that was " + ('matched by all parent routes. The current pathname base is "' + parentPathnameBase + '" ') + ('but pathname "' + parsedLocationArg.pathname + '" was given in the `location` prop.')) : invariant(false) : void 0;
    location2 = parsedLocationArg;
  } else {
    location2 = locationFromContext;
  }
  let pathname = location2.pathname || "/";
  let remainingPathname = pathname;
  if (parentPathnameBase !== "/") {
    let parentSegments = parentPathnameBase.replace(/^\//, "").split("/");
    let segments = pathname.replace(/^\//, "").split("/");
    remainingPathname = "/" + segments.slice(parentSegments.length).join("/");
  }
  let matches = matchRoutes(routes, {
    pathname: remainingPathname
  });
  if (false) {
    false ? warning(parentRoute || matches != null, 'No routes matched location "' + location2.pathname + location2.search + location2.hash + '" ') : void 0;
    false ? warning(matches == null || matches[matches.length - 1].route.element !== void 0 || matches[matches.length - 1].route.Component !== void 0 || matches[matches.length - 1].route.lazy !== void 0, 'Matched leaf route at location "' + location2.pathname + location2.search + location2.hash + '" does not have an element or Component. This means it will render an <Outlet /> with a null value by default resulting in an "empty" page.') : void 0;
  }
  let renderedMatches = _renderMatches(matches && matches.map((match) => Object.assign({}, match, {
    params: Object.assign({}, parentParams, match.params),
    pathname: joinPaths([
      parentPathnameBase,
      // Re-encode pathnames that were decoded inside matchRoutes
      navigator2.encodeLocation ? navigator2.encodeLocation(match.pathname).pathname : match.pathname
    ]),
    pathnameBase: match.pathnameBase === "/" ? parentPathnameBase : joinPaths([
      parentPathnameBase,
      // Re-encode pathnames that were decoded inside matchRoutes
      navigator2.encodeLocation ? navigator2.encodeLocation(match.pathnameBase).pathname : match.pathnameBase
    ])
  })), parentMatches, dataRouterState, future);
  if (locationArg && renderedMatches) {
    return /* @__PURE__ */ React.createElement(LocationContext.Provider, {
      value: {
        location: _extends2({
          pathname: "/",
          search: "",
          hash: "",
          state: null,
          key: "default"
        }, location2),
        navigationType: Action.Pop
      }
    }, renderedMatches);
  }
  return renderedMatches;
}
function DefaultErrorComponent() {
  let error = useRouteError();
  let message = isRouteErrorResponse(error) ? error.status + " " + error.statusText : error instanceof Error ? error.message : JSON.stringify(error);
  let stack = error instanceof Error ? error.stack : null;
  let lightgrey = "rgba(200,200,200, 0.5)";
  let preStyles = {
    padding: "0.5rem",
    backgroundColor: lightgrey
  };
  let codeStyles = {
    padding: "2px 4px",
    backgroundColor: lightgrey
  };
  let devInfo = null;
  if (false) {
    console.error("Error handled by React Router default ErrorBoundary:", error);
    devInfo = /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("p", null, "\u{1F4BF} Hey developer \u{1F44B}"), /* @__PURE__ */ React.createElement("p", null, "You can provide a way better UX than this when your app throws errors by providing your own ", /* @__PURE__ */ React.createElement("code", {
      style: codeStyles
    }, "ErrorBoundary"), " or", " ", /* @__PURE__ */ React.createElement("code", {
      style: codeStyles
    }, "errorElement"), " prop on your route."));
  }
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("h2", null, "Unexpected Application Error!"), /* @__PURE__ */ React.createElement("h3", {
    style: {
      fontStyle: "italic"
    }
  }, message), stack ? /* @__PURE__ */ React.createElement("pre", {
    style: preStyles
  }, stack) : null, devInfo);
}
var defaultErrorElement = /* @__PURE__ */ React.createElement(DefaultErrorComponent, null);
var RenderErrorBoundary = class extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      location: props.location,
      revalidation: props.revalidation,
      error: props.error
    };
  }
  static getDerivedStateFromError(error) {
    return {
      error
    };
  }
  static getDerivedStateFromProps(props, state2) {
    if (state2.location !== props.location || state2.revalidation !== "idle" && props.revalidation === "idle") {
      return {
        error: props.error,
        location: props.location,
        revalidation: props.revalidation
      };
    }
    return {
      error: props.error !== void 0 ? props.error : state2.error,
      location: state2.location,
      revalidation: props.revalidation || state2.revalidation
    };
  }
  componentDidCatch(error, errorInfo) {
    console.error("React Router caught the following error during render", error, errorInfo);
  }
  render() {
    return this.state.error !== void 0 ? /* @__PURE__ */ React.createElement(RouteContext.Provider, {
      value: this.props.routeContext
    }, /* @__PURE__ */ React.createElement(RouteErrorContext.Provider, {
      value: this.state.error,
      children: this.props.component
    })) : this.props.children;
  }
};
function RenderedRoute(_ref) {
  let {
    routeContext,
    match,
    children
  } = _ref;
  let dataRouterContext = React.useContext(DataRouterContext);
  if (dataRouterContext && dataRouterContext.static && dataRouterContext.staticContext && (match.route.errorElement || match.route.ErrorBoundary)) {
    dataRouterContext.staticContext._deepestRenderedBoundaryId = match.route.id;
  }
  return /* @__PURE__ */ React.createElement(RouteContext.Provider, {
    value: routeContext
  }, children);
}
function _renderMatches(matches, parentMatches, dataRouterState, future) {
  var _dataRouterState;
  if (parentMatches === void 0) {
    parentMatches = [];
  }
  if (dataRouterState === void 0) {
    dataRouterState = null;
  }
  if (future === void 0) {
    future = null;
  }
  if (matches == null) {
    var _future;
    if (!dataRouterState) {
      return null;
    }
    if (dataRouterState.errors) {
      matches = dataRouterState.matches;
    } else if ((_future = future) != null && _future.v7_partialHydration && parentMatches.length === 0 && !dataRouterState.initialized && dataRouterState.matches.length > 0) {
      matches = dataRouterState.matches;
    } else {
      return null;
    }
  }
  let renderedMatches = matches;
  let errors = (_dataRouterState = dataRouterState) == null ? void 0 : _dataRouterState.errors;
  if (errors != null) {
    let errorIndex = renderedMatches.findIndex((m) => m.route.id && (errors == null ? void 0 : errors[m.route.id]) !== void 0);
    !(errorIndex >= 0) ? false ? invariant(false, "Could not find a matching route for errors on route IDs: " + Object.keys(errors).join(",")) : invariant(false) : void 0;
    renderedMatches = renderedMatches.slice(0, Math.min(renderedMatches.length, errorIndex + 1));
  }
  let renderFallback = false;
  let fallbackIndex = -1;
  if (dataRouterState && future && future.v7_partialHydration) {
    for (let i = 0; i < renderedMatches.length; i++) {
      let match = renderedMatches[i];
      if (match.route.HydrateFallback || match.route.hydrateFallbackElement) {
        fallbackIndex = i;
      }
      if (match.route.id) {
        let {
          loaderData,
          errors: errors2
        } = dataRouterState;
        let needsToRunLoader = match.route.loader && loaderData[match.route.id] === void 0 && (!errors2 || errors2[match.route.id] === void 0);
        if (match.route.lazy || needsToRunLoader) {
          renderFallback = true;
          if (fallbackIndex >= 0) {
            renderedMatches = renderedMatches.slice(0, fallbackIndex + 1);
          } else {
            renderedMatches = [renderedMatches[0]];
          }
          break;
        }
      }
    }
  }
  return renderedMatches.reduceRight((outlet, match, index) => {
    let error;
    let shouldRenderHydrateFallback = false;
    let errorElement = null;
    let hydrateFallbackElement = null;
    if (dataRouterState) {
      error = errors && match.route.id ? errors[match.route.id] : void 0;
      errorElement = match.route.errorElement || defaultErrorElement;
      if (renderFallback) {
        if (fallbackIndex < 0 && index === 0) {
          warningOnce("route-fallback", false, "No `HydrateFallback` element provided to render during initial hydration");
          shouldRenderHydrateFallback = true;
          hydrateFallbackElement = null;
        } else if (fallbackIndex === index) {
          shouldRenderHydrateFallback = true;
          hydrateFallbackElement = match.route.hydrateFallbackElement || null;
        }
      }
    }
    let matches2 = parentMatches.concat(renderedMatches.slice(0, index + 1));
    let getChildren = () => {
      let children;
      if (error) {
        children = errorElement;
      } else if (shouldRenderHydrateFallback) {
        children = hydrateFallbackElement;
      } else if (match.route.Component) {
        children = /* @__PURE__ */ React.createElement(match.route.Component, null);
      } else if (match.route.element) {
        children = match.route.element;
      } else {
        children = outlet;
      }
      return /* @__PURE__ */ React.createElement(RenderedRoute, {
        match,
        routeContext: {
          outlet,
          matches: matches2,
          isDataRoute: dataRouterState != null
        },
        children
      });
    };
    return dataRouterState && (match.route.ErrorBoundary || match.route.errorElement || index === 0) ? /* @__PURE__ */ React.createElement(RenderErrorBoundary, {
      location: dataRouterState.location,
      revalidation: dataRouterState.revalidation,
      component: errorElement,
      error,
      children: getChildren(),
      routeContext: {
        outlet: null,
        matches: matches2,
        isDataRoute: true
      }
    }) : getChildren();
  }, null);
}
var DataRouterHook = /* @__PURE__ */ (function(DataRouterHook3) {
  DataRouterHook3["UseBlocker"] = "useBlocker";
  DataRouterHook3["UseRevalidator"] = "useRevalidator";
  DataRouterHook3["UseNavigateStable"] = "useNavigate";
  return DataRouterHook3;
})(DataRouterHook || {});
var DataRouterStateHook = /* @__PURE__ */ (function(DataRouterStateHook3) {
  DataRouterStateHook3["UseBlocker"] = "useBlocker";
  DataRouterStateHook3["UseLoaderData"] = "useLoaderData";
  DataRouterStateHook3["UseActionData"] = "useActionData";
  DataRouterStateHook3["UseRouteError"] = "useRouteError";
  DataRouterStateHook3["UseNavigation"] = "useNavigation";
  DataRouterStateHook3["UseRouteLoaderData"] = "useRouteLoaderData";
  DataRouterStateHook3["UseMatches"] = "useMatches";
  DataRouterStateHook3["UseRevalidator"] = "useRevalidator";
  DataRouterStateHook3["UseNavigateStable"] = "useNavigate";
  DataRouterStateHook3["UseRouteId"] = "useRouteId";
  return DataRouterStateHook3;
})(DataRouterStateHook || {});
function useDataRouterContext(hookName) {
  let ctx = React.useContext(DataRouterContext);
  !ctx ? false ? invariant(false, getDataRouterConsoleError(hookName)) : invariant(false) : void 0;
  return ctx;
}
function useDataRouterState(hookName) {
  let state2 = React.useContext(DataRouterStateContext);
  !state2 ? false ? invariant(false, getDataRouterConsoleError(hookName)) : invariant(false) : void 0;
  return state2;
}
function useRouteContext(hookName) {
  let route = React.useContext(RouteContext);
  !route ? false ? invariant(false, getDataRouterConsoleError(hookName)) : invariant(false) : void 0;
  return route;
}
function useCurrentRouteId(hookName) {
  let route = useRouteContext(hookName);
  let thisRoute = route.matches[route.matches.length - 1];
  !thisRoute.route.id ? false ? invariant(false, hookName + ' can only be used on routes that contain a unique "id"') : invariant(false) : void 0;
  return thisRoute.route.id;
}
function useRouteError() {
  var _state$errors;
  let error = React.useContext(RouteErrorContext);
  let state2 = useDataRouterState(DataRouterStateHook.UseRouteError);
  let routeId = useCurrentRouteId(DataRouterStateHook.UseRouteError);
  if (error !== void 0) {
    return error;
  }
  return (_state$errors = state2.errors) == null ? void 0 : _state$errors[routeId];
}
function useNavigateStable() {
  let {
    router
  } = useDataRouterContext(DataRouterHook.UseNavigateStable);
  let id = useCurrentRouteId(DataRouterStateHook.UseNavigateStable);
  let activeRef = React.useRef(false);
  useIsomorphicLayoutEffect(() => {
    activeRef.current = true;
  });
  let navigate = React.useCallback(function(to, options) {
    if (options === void 0) {
      options = {};
    }
    false ? warning(activeRef.current, navigateEffectWarning) : void 0;
    if (!activeRef.current) return;
    if (typeof to === "number") {
      router.navigate(to);
    } else {
      router.navigate(to, _extends2({
        fromRouteId: id
      }, options));
    }
  }, [router, id]);
  return navigate;
}
var alreadyWarned$1 = {};
function warningOnce(key, cond, message) {
  if (!cond && !alreadyWarned$1[key]) {
    alreadyWarned$1[key] = true;
    false ? warning(false, message) : void 0;
  }
}
function warnOnce(key, message) {
  if (false) {
    alreadyWarned[message] = true;
    console.warn(message);
  }
}
var logDeprecation = (flag, msg, link) => warnOnce(flag, "\u26A0\uFE0F React Router Future Flag Warning: " + msg + ". " + ("You can use the `" + flag + "` future flag to opt-in early. ") + ("For more information, see " + link + "."));
function logV6DeprecationWarnings(renderFuture, routerFuture) {
  if ((renderFuture == null ? void 0 : renderFuture.v7_startTransition) === void 0) {
    logDeprecation("v7_startTransition", "React Router will begin wrapping state updates in `React.startTransition` in v7", "https://reactrouter.com/v6/upgrading/future#v7_starttransition");
  }
  if ((renderFuture == null ? void 0 : renderFuture.v7_relativeSplatPath) === void 0 && (!routerFuture || routerFuture.v7_relativeSplatPath === void 0)) {
    logDeprecation("v7_relativeSplatPath", "Relative route resolution within Splat routes is changing in v7", "https://reactrouter.com/v6/upgrading/future#v7_relativesplatpath");
  }
  if (routerFuture) {
    if (routerFuture.v7_fetcherPersist === void 0) {
      logDeprecation("v7_fetcherPersist", "The persistence behavior of fetchers is changing in v7", "https://reactrouter.com/v6/upgrading/future#v7_fetcherpersist");
    }
    if (routerFuture.v7_normalizeFormMethod === void 0) {
      logDeprecation("v7_normalizeFormMethod", "Casing of `formMethod` fields is being normalized to uppercase in v7", "https://reactrouter.com/v6/upgrading/future#v7_normalizeformmethod");
    }
    if (routerFuture.v7_partialHydration === void 0) {
      logDeprecation("v7_partialHydration", "`RouterProvider` hydration behavior is changing in v7", "https://reactrouter.com/v6/upgrading/future#v7_partialhydration");
    }
    if (routerFuture.v7_skipActionErrorRevalidation === void 0) {
      logDeprecation("v7_skipActionErrorRevalidation", "The revalidation behavior after 4xx/5xx `action` responses is changing in v7", "https://reactrouter.com/v6/upgrading/future#v7_skipactionerrorrevalidation");
    }
  }
}
var START_TRANSITION = "startTransition";
var startTransitionImpl = React[START_TRANSITION];
function MemoryRouter(_ref3) {
  let {
    basename,
    children,
    initialEntries,
    initialIndex,
    future
  } = _ref3;
  let historyRef = React.useRef();
  if (historyRef.current == null) {
    historyRef.current = createMemoryHistory({
      initialEntries,
      initialIndex,
      v5Compat: true
    });
  }
  let history = historyRef.current;
  let [state2, setStateImpl] = React.useState({
    action: history.action,
    location: history.location
  });
  let {
    v7_startTransition
  } = future || {};
  let setState = React.useCallback((newState) => {
    v7_startTransition && startTransitionImpl ? startTransitionImpl(() => setStateImpl(newState)) : setStateImpl(newState);
  }, [setStateImpl, v7_startTransition]);
  React.useLayoutEffect(() => history.listen(setState), [history, setState]);
  React.useEffect(() => logV6DeprecationWarnings(future), [future]);
  return /* @__PURE__ */ React.createElement(Router, {
    basename,
    children,
    location: state2.location,
    navigationType: state2.action,
    navigator: history,
    future
  });
}
function Route(_props) {
  false ? invariant(false, "A <Route> is only ever to be used as the child of <Routes> element, never rendered directly. Please wrap your <Route> in a <Routes>.") : invariant(false);
}
function Router(_ref5) {
  let {
    basename: basenameProp = "/",
    children = null,
    location: locationProp,
    navigationType = Action.Pop,
    navigator: navigator2,
    static: staticProp = false,
    future
  } = _ref5;
  !!useInRouterContext() ? false ? invariant(false, "You cannot render a <Router> inside another <Router>. You should never have more than one in your app.") : invariant(false) : void 0;
  let basename = basenameProp.replace(/^\/*/, "/");
  let navigationContext = React.useMemo(() => ({
    basename,
    navigator: navigator2,
    static: staticProp,
    future: _extends2({
      v7_relativeSplatPath: false
    }, future)
  }), [basename, future, navigator2, staticProp]);
  if (typeof locationProp === "string") {
    locationProp = parsePath(locationProp);
  }
  let {
    pathname = "/",
    search = "",
    hash = "",
    state: state2 = null,
    key = "default"
  } = locationProp;
  let locationContext = React.useMemo(() => {
    let trailingPathname = stripBasename(pathname, basename);
    if (trailingPathname == null) {
      return null;
    }
    return {
      location: {
        pathname: trailingPathname,
        search,
        hash,
        state: state2,
        key
      },
      navigationType
    };
  }, [basename, pathname, search, hash, state2, key, navigationType]);
  false ? warning(locationContext != null, '<Router basename="' + basename + '"> is not able to match the URL ' + ('"' + pathname + search + hash + '" because it does not start with the ') + "basename, so the <Router> won't render anything.") : void 0;
  if (locationContext == null) {
    return null;
  }
  return /* @__PURE__ */ React.createElement(NavigationContext.Provider, {
    value: navigationContext
  }, /* @__PURE__ */ React.createElement(LocationContext.Provider, {
    children,
    value: locationContext
  }));
}
function Routes(_ref6) {
  let {
    children,
    location: location2
  } = _ref6;
  return useRoutes(createRoutesFromChildren(children), location2);
}
var neverSettledPromise = new Promise(() => {
});
function createRoutesFromChildren(children, parentPath) {
  if (parentPath === void 0) {
    parentPath = [];
  }
  let routes = [];
  React.Children.forEach(children, (element, index) => {
    if (!/* @__PURE__ */ React.isValidElement(element)) {
      return;
    }
    let treePath = [...parentPath, index];
    if (element.type === React.Fragment) {
      routes.push.apply(routes, createRoutesFromChildren(element.props.children, treePath));
      return;
    }
    !(element.type === Route) ? false ? invariant(false, "[" + (typeof element.type === "string" ? element.type : element.type.name) + "] is not a <Route> component. All component children of <Routes> must be a <Route> or <React.Fragment>") : invariant(false) : void 0;
    !(!element.props.index || !element.props.children) ? false ? invariant(false, "An index route cannot have child routes.") : invariant(false) : void 0;
    let route = {
      id: element.props.id || treePath.join("-"),
      caseSensitive: element.props.caseSensitive,
      element: element.props.element,
      Component: element.props.Component,
      index: element.props.index,
      path: element.props.path,
      loader: element.props.loader,
      action: element.props.action,
      errorElement: element.props.errorElement,
      ErrorBoundary: element.props.ErrorBoundary,
      hasErrorBoundary: element.props.ErrorBoundary != null || element.props.errorElement != null,
      shouldRevalidate: element.props.shouldRevalidate,
      handle: element.props.handle,
      lazy: element.props.lazy
    };
    if (element.props.children) {
      route.children = createRoutesFromChildren(element.props.children, treePath);
    }
    routes.push(route);
  });
  return routes;
}

// node_modules/react-router-dom/dist/index.js
function _extends3() {
  return _extends3 = Object.assign ? Object.assign.bind() : function(n) {
    for (var e = 1; e < arguments.length; e++) {
      var t = arguments[e];
      for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]);
    }
    return n;
  }, _extends3.apply(null, arguments);
}
function _objectWithoutPropertiesLoose(r, e) {
  if (null == r) return {};
  var t = {};
  for (var n in r) if ({}.hasOwnProperty.call(r, n)) {
    if (-1 !== e.indexOf(n)) continue;
    t[n] = r[n];
  }
  return t;
}
function isModifiedEvent(event) {
  return !!(event.metaKey || event.altKey || event.ctrlKey || event.shiftKey);
}
function shouldProcessLinkClick(event, target) {
  return event.button === 0 && // Ignore everything but left clicks
  (!target || target === "_self") && // Let browser handle "target=_blank" etc.
  !isModifiedEvent(event);
}
var _excluded = ["onClick", "relative", "reloadDocument", "replace", "state", "target", "to", "preventScrollReset", "viewTransition"];
var _excluded2 = ["aria-current", "caseSensitive", "className", "end", "style", "to", "viewTransition", "children"];
var REACT_ROUTER_VERSION = "6";
try {
  window.__reactRouterVersion = REACT_ROUTER_VERSION;
} catch (e) {
}
var ViewTransitionContext = /* @__PURE__ */ React2.createContext({
  isTransitioning: false
});
if (false) {
  ViewTransitionContext.displayName = "ViewTransition";
}
if (false) {
  FetchersContext.displayName = "Fetchers";
}
var START_TRANSITION2 = "startTransition";
var startTransitionImpl2 = React2[START_TRANSITION2];
var FLUSH_SYNC = "flushSync";
var flushSyncImpl = ReactDOM[FLUSH_SYNC];
var USE_ID = "useId";
var useIdImpl = React2[USE_ID];
if (false) {
  HistoryRouter.displayName = "unstable_HistoryRouter";
}
var isBrowser = typeof window !== "undefined" && typeof window.document !== "undefined" && typeof window.document.createElement !== "undefined";
var ABSOLUTE_URL_REGEX = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
var Link = /* @__PURE__ */ React2.forwardRef(function LinkWithRef(_ref7, ref) {
  let {
    onClick,
    relative,
    reloadDocument,
    replace: replace2,
    state: state2,
    target,
    to,
    preventScrollReset,
    viewTransition
  } = _ref7, rest = _objectWithoutPropertiesLoose(_ref7, _excluded);
  let {
    basename
  } = React2.useContext(NavigationContext);
  let absoluteHref;
  let isExternal = false;
  if (typeof to === "string" && ABSOLUTE_URL_REGEX.test(to)) {
    absoluteHref = to;
    if (isBrowser) {
      try {
        let currentUrl = new URL(window.location.href);
        let targetUrl = to.startsWith("//") ? new URL(currentUrl.protocol + to) : new URL(to);
        let path = stripBasename(targetUrl.pathname, basename);
        if (targetUrl.origin === currentUrl.origin && path != null) {
          to = path + targetUrl.search + targetUrl.hash;
        } else {
          isExternal = true;
        }
      } catch (e) {
        false ? warning(false, '<Link to="' + to + '"> contains an invalid URL which will probably break when clicked - please update to a valid URL path.') : void 0;
      }
    }
  }
  let href = useHref(to, {
    relative
  });
  let internalOnClick = useLinkClickHandler(to, {
    replace: replace2,
    state: state2,
    target,
    preventScrollReset,
    relative,
    viewTransition
  });
  function handleClick(event) {
    if (onClick) onClick(event);
    if (!event.defaultPrevented) {
      internalOnClick(event);
    }
  }
  return (
    // eslint-disable-next-line jsx-a11y/anchor-has-content
    /* @__PURE__ */ React2.createElement("a", _extends3({}, rest, {
      href: absoluteHref || href,
      onClick: isExternal || reloadDocument ? onClick : handleClick,
      ref,
      target
    }))
  );
});
if (false) {
  Link.displayName = "Link";
}
var NavLink = /* @__PURE__ */ React2.forwardRef(function NavLinkWithRef(_ref8, ref) {
  let {
    "aria-current": ariaCurrentProp = "page",
    caseSensitive = false,
    className: classNameProp = "",
    end = false,
    style: styleProp,
    to,
    viewTransition,
    children
  } = _ref8, rest = _objectWithoutPropertiesLoose(_ref8, _excluded2);
  let path = useResolvedPath(to, {
    relative: rest.relative
  });
  let location2 = useLocation();
  let routerState = React2.useContext(DataRouterStateContext);
  let {
    navigator: navigator2,
    basename
  } = React2.useContext(NavigationContext);
  let isTransitioning = routerState != null && // Conditional usage is OK here because the usage of a data router is static
  // eslint-disable-next-line react-hooks/rules-of-hooks
  useViewTransitionState(path) && viewTransition === true;
  let toPathname = navigator2.encodeLocation ? navigator2.encodeLocation(path).pathname : path.pathname;
  let locationPathname = location2.pathname;
  let nextLocationPathname = routerState && routerState.navigation && routerState.navigation.location ? routerState.navigation.location.pathname : null;
  if (!caseSensitive) {
    locationPathname = locationPathname.toLowerCase();
    nextLocationPathname = nextLocationPathname ? nextLocationPathname.toLowerCase() : null;
    toPathname = toPathname.toLowerCase();
  }
  if (nextLocationPathname && basename) {
    nextLocationPathname = stripBasename(nextLocationPathname, basename) || nextLocationPathname;
  }
  const endSlashPosition = toPathname !== "/" && toPathname.endsWith("/") ? toPathname.length - 1 : toPathname.length;
  let isActive = locationPathname === toPathname || !end && locationPathname.startsWith(toPathname) && locationPathname.charAt(endSlashPosition) === "/";
  let isPending = nextLocationPathname != null && (nextLocationPathname === toPathname || !end && nextLocationPathname.startsWith(toPathname) && nextLocationPathname.charAt(toPathname.length) === "/");
  let renderProps = {
    isActive,
    isPending,
    isTransitioning
  };
  let ariaCurrent = isActive ? ariaCurrentProp : void 0;
  let className;
  if (typeof classNameProp === "function") {
    className = classNameProp(renderProps);
  } else {
    className = [classNameProp, isActive ? "active" : null, isPending ? "pending" : null, isTransitioning ? "transitioning" : null].filter(Boolean).join(" ");
  }
  let style = typeof styleProp === "function" ? styleProp(renderProps) : styleProp;
  return /* @__PURE__ */ React2.createElement(Link, _extends3({}, rest, {
    "aria-current": ariaCurrent,
    className,
    ref,
    style,
    to,
    viewTransition
  }), typeof children === "function" ? children(renderProps) : children);
});
if (false) {
  NavLink.displayName = "NavLink";
}
if (false) {
  Form.displayName = "Form";
}
if (false) {
  ScrollRestoration.displayName = "ScrollRestoration";
}
var DataRouterHook2;
(function(DataRouterHook3) {
  DataRouterHook3["UseScrollRestoration"] = "useScrollRestoration";
  DataRouterHook3["UseSubmit"] = "useSubmit";
  DataRouterHook3["UseSubmitFetcher"] = "useSubmitFetcher";
  DataRouterHook3["UseFetcher"] = "useFetcher";
  DataRouterHook3["useViewTransitionState"] = "useViewTransitionState";
})(DataRouterHook2 || (DataRouterHook2 = {}));
var DataRouterStateHook2;
(function(DataRouterStateHook3) {
  DataRouterStateHook3["UseFetcher"] = "useFetcher";
  DataRouterStateHook3["UseFetchers"] = "useFetchers";
  DataRouterStateHook3["UseScrollRestoration"] = "useScrollRestoration";
})(DataRouterStateHook2 || (DataRouterStateHook2 = {}));
function useDataRouterContext2(hookName) {
  let ctx = React2.useContext(DataRouterContext);
  !ctx ? false ? invariant(false, getDataRouterConsoleError(hookName)) : invariant(false) : void 0;
  return ctx;
}
function useLinkClickHandler(to, _temp) {
  let {
    target,
    replace: replaceProp,
    state: state2,
    preventScrollReset,
    relative,
    viewTransition
  } = _temp === void 0 ? {} : _temp;
  let navigate = useNavigate();
  let location2 = useLocation();
  let path = useResolvedPath(to, {
    relative
  });
  return React2.useCallback((event) => {
    if (shouldProcessLinkClick(event, target)) {
      event.preventDefault();
      let replace2 = replaceProp !== void 0 ? replaceProp : createPath(location2) === createPath(path);
      navigate(to, {
        replace: replace2,
        state: state2,
        preventScrollReset,
        relative,
        viewTransition
      });
    }
  }, [location2, navigate, path, replaceProp, state2, target, to, preventScrollReset, relative, viewTransition]);
}
function useViewTransitionState(to, opts) {
  if (opts === void 0) {
    opts = {};
  }
  let vtContext = React2.useContext(ViewTransitionContext);
  !(vtContext != null) ? false ? invariant(false, "`useViewTransitionState` must be used within `react-router-dom`'s `RouterProvider`.  Did you accidentally import `RouterProvider` from `react-router`?") : invariant(false) : void 0;
  let {
    basename
  } = useDataRouterContext2(DataRouterHook2.useViewTransitionState);
  let path = useResolvedPath(to, {
    relative: opts.relative
  });
  if (!vtContext.isTransitioning) {
    return false;
  }
  let currentPath = stripBasename(vtContext.currentLocation.pathname, basename) || vtContext.currentLocation.pathname;
  let nextPath = stripBasename(vtContext.nextLocation.pathname, basename) || vtContext.nextLocation.pathname;
  return matchPath(path.pathname, nextPath) != null || matchPath(path.pathname, currentPath) != null;
}

// app/Place.jsx
var import_framer_motion7 = require("framer-motion");

// app/proto/Icon.jsx
var import_react = __toESM(require("react"), 1);
var P = {
  search: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("circle", { cx: "9", cy: "9", r: "5.5" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "m13 13 3.5 3.5" })),
  aside: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("rect", { x: "3.5", y: "5", width: "13", height: "11", rx: "2" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "M3.5 8.5h13M8 12h4" })),
  send: /* @__PURE__ */ import_react.default.createElement("path", { d: "M3.5 10 16.5 4l-4 12-3-5-6-1Z" }),
  mail: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("rect", { x: "3", y: "5", width: "14", height: "10", rx: "2" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "m3.5 6 6.5 5 6.5-5" })),
  check: /* @__PURE__ */ import_react.default.createElement("path", { d: "m4.5 10.5 3.5 3.5 7.5-8" }),
  doc: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("path", { d: "M6 3.5h5.5l3 3V16a.5.5 0 0 1-.5.5H6a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5Z" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "M8 10h5M8 13h4" })),
  chev: /* @__PURE__ */ import_react.default.createElement("path", { d: "m8 5 5 5-5 5" }),
  up: /* @__PURE__ */ import_react.default.createElement("path", { d: "M10 15.5v-11M5.5 9 10 4.5 14.5 9" }),
  plus: /* @__PURE__ */ import_react.default.createElement("path", { d: "M10 4.5v11M4.5 10h11" }),
  side: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("rect", { x: "3", y: "4", width: "14", height: "12", rx: "2" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "M8 4v12" })),
  sun: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("circle", { cx: "10", cy: "10", r: "3.5" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "M10 2.5v1.5M10 16v1.5M2.5 10H4M16 10h1.5M4.7 4.7l1 1M14.3 14.3l1 1M4.7 15.3l1-1M14.3 5.7l1-1" })),
  moon: /* @__PURE__ */ import_react.default.createElement("path", { d: "M15.5 12.5A6 6 0 0 1 7.5 4.5a6 6 0 1 0 8 8Z" }),
  person: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("circle", { cx: "10", cy: "7", r: "3" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "M4.5 16c1-3 3-4.5 5.5-4.5s4.5 1.5 5.5 4.5" })),
  briefcase: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("rect", { x: "3", y: "6.5", width: "14", height: "10", rx: "2" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "M7.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 12.5 5v1.5M3 11h14" })),
  cube: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("path", { d: "M10 3 16.5 6.5v7L10 17l-6.5-3.5v-7L10 3Z" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "M3.5 6.5 10 10l6.5-3.5M10 10v7" })),
  spark: /* @__PURE__ */ import_react.default.createElement("path", { d: "M10 3v4M10 13v4M3 10h4M13 10h4M5.5 5.5l2 2M12.5 12.5l2 2M5.5 14.5l2-2M12.5 7.5l2-2" }),
  cap: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("path", { d: "M2.5 8 10 4.5 17.5 8 10 11.5 2.5 8Z" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "M5.5 9.5v3.5c1.2 1.2 2.7 1.8 4.5 1.8s3.3-.6 4.5-1.8V9.5" })),
  layers: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("path", { d: "M10 3.5 17 7l-7 3.5L3 7l7-3.5Z" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "m3 10.5 7 3.5 7-3.5M3 14l7 3.5 7-3.5" })),
  shield: /* @__PURE__ */ import_react.default.createElement("path", { d: "M10 3 16 5.5V10c0 3.5-2.6 6-6 7-3.4-1-6-3.5-6-7V5.5L10 3Z" }),
  clock: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("circle", { cx: "10", cy: "10", r: "6.5" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "M10 6.5V10l2.5 1.5" })),
  pin: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("path", { d: "M10 17s5.5-5 5.5-9a5.5 5.5 0 0 0-11 0c0 4 5.5 9 5.5 9Z" }), /* @__PURE__ */ import_react.default.createElement("circle", { cx: "10", cy: "8", r: "2" })),
  pound: /* @__PURE__ */ import_react.default.createElement("path", { d: "M13.5 5.5A3 3 0 0 0 8 7v8.5M6 15.5h8M6 10.5h5" }),
  chat: /* @__PURE__ */ import_react.default.createElement("path", { d: "M4 5.5A1.5 1.5 0 0 1 5.5 4h9A1.5 1.5 0 0 1 16 5.5v6a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 3v-3H5.5A1.5 1.5 0 0 1 4 11.5v-6Z" }),
  bot: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("rect", { x: "4", y: "7", width: "12", height: "9", rx: "2.5" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "M10 7V4.5M7.5 11h.01M12.5 11h.01" })),
  key: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("circle", { cx: "7", cy: "13", r: "3" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "m9.2 10.8 6.3-6.3M13 7l2 2" })),
  bell: /* @__PURE__ */ import_react.default.createElement("path", { d: "M6 13.5V9a4 4 0 0 1 8 0v4.5l1.5 1.5h-11L6 13.5ZM8.5 17h3" }),
  palette: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("path", { d: "M10 3.5a6.5 6.5 0 1 0 0 13c1 0 1.5-.7 1.5-1.5 0-1.2 1-1.8 2-1.8h1.3A1.7 1.7 0 0 0 16.5 11.5 8 8 0 0 0 10 3.5Z" }), /* @__PURE__ */ import_react.default.createElement("circle", { cx: "7", cy: "9", r: ".8" }), /* @__PURE__ */ import_react.default.createElement("circle", { cx: "10", cy: "7", r: ".8" }), /* @__PURE__ */ import_react.default.createElement("circle", { cx: "13", cy: "9", r: ".8" })),
  home: /* @__PURE__ */ import_react.default.createElement("path", { d: "M4 9 10 4l6 5v7a.5.5 0 0 1-.5.5H12V12H8v4.5H4.5A.5.5 0 0 1 4 16V9Z" }),
  back: /* @__PURE__ */ import_react.default.createElement("path", { d: "M12 5 7 10l5 5" }),
  external: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("path", { d: "M11.5 4H16v4.5M16 4l-7.5 7.5" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "M8 5H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-3" })),
  // Plan 032 S1: the places in the left column, from the design's prototype.
  convo: /* @__PURE__ */ import_react.default.createElement("path", { d: "M3.5 5.5h13M3.5 10h8.5M3.5 14.5h11" }),
  paths: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("circle", { cx: "4.5", cy: "15.5", r: "1.8" }), /* @__PURE__ */ import_react.default.createElement("circle", { cx: "15.5", cy: "4.5", r: "1.8" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "M6.5 15.5h3.5a2.5 2.5 0 0 0 2.5-2.5V7a2.5 2.5 0 0 1 1.2-2.1" })),
  people: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("circle", { cx: "7.5", cy: "7", r: "3" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "M2.5 16.5c.6-3 2.8-4.3 5-4.3s4.4 1.3 5 4.3M13.5 4a2.8 2.8 0 0 1 0 5.6M15.5 12.8c1.2.6 2 1.9 2.3 3.7" })),
  work: /* @__PURE__ */ import_react.default.createElement("path", { d: "M2.5 10h3l2-5 3.5 10 2-5h4.5" }),
  tray: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("path", { d: "M2.5 11.5 4.5 4a1.3 1.3 0 0 1 1.3-.9h8.4a1.3 1.3 0 0 1 1.3.9l2 7.5V15a1.8 1.8 0 0 1-1.8 1.8H4.3A1.8 1.8 0 0 1 2.5 15Z" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "M2.5 11.5h4l1.2 2h4.6l1.2-2h4" })),
  copy: /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("rect", { x: "7", y: "7", width: "9", height: "9", rx: "1.5" }), /* @__PURE__ */ import_react.default.createElement("path", { d: "M13 7V5.5A1.5 1.5 0 0 0 11.5 4h-6A1.5 1.5 0 0 0 4 5.5v6A1.5 1.5 0 0 0 5.5 13H7" }))
};
function Icon({ name, size = 18 }) {
  return /* @__PURE__ */ import_react.default.createElement("svg", { width: size, height: size, viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", strokeWidth: "1.5", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, style: { flex: "none" } }, P[name]);
}

// app/proto/ListPage.jsx
var import_react2 = __toESM(require("react"), 1);
var import_framer_motion = require("framer-motion");

// app/data.js
var person = { first: "You" };
var roles = [];
var decisions = [];
var happened = [];
var people = [];
var lines = [];
var groups = [];
var gaps = [];
var bank = { entries: [] };
var accounts = [];
var mail = null;
var permissions = null;
var needs = null;
var foryou = null;
var jobs = null;
var read = { text: "" };
var tracks = [];
var counts = {};
var sideRows = [];
var summaries = [];
var HANDS = /clean|kitchen|porter|catering|warehouse|operative|host|front of house|events|hospitality|picker|packer|steward|housekeep|caretaker/i;
var trackOf = (title = "") => HANDS.test(title) ? "hands" : "career";
var first = (s) => String(s ?? "").trim().split(/\s+/)[0] || "You";
var mailAccounts = (m) => Array.isArray(m?.accounts) ? m.accounts : [];
var inboxConnected = (a) => a?.connected === true || a?.password_set === true;
var mailNeedsReconnect = (m = mail) => mailAccounts(m).some((a) => a?.needs_reconnect === true);
var mailConnected = (m = mail) => mailAccounts(m).some((a) => a && a.needs_reconnect !== true && inboxConnected(a));
var mailIsGmail = (m = mail) => mailAccounts(m).some((a) => a?.provider === "gmail");
function mailStatus(m = mail) {
  if (mailNeedsReconnect(m)) return "needs_reconnect";
  if (mailConnected(m)) return "connected";
  if (m?.gmail_client_ready === false) return "pending";
  return "none";
}
function setupScreens(path, a = {}) {
  const qs = (path?.qs ?? []).filter((q) => !q.when || (q.when.equals ?? []).includes(a[q.when.key]));
  return ["hello", "path", "name", "where", "rtw", ...qs.map((q) => q.key), "done", "want", "when", "doors", "understood", "email", "may"];
}
function setupTarget(screens, next, emailFinished) {
  return screens.indexOf(!emailFinished && next === "may" ? "email" : next);
}
function lineOf(title = "") {
  const t = String(title).toLowerCase();
  const found = lines.find((l) => (l.covers ?? []).some((c) => t.includes(String(c).toLowerCase())) || t.includes(l.name.toLowerCase()));
  return found?.id ?? null;
}
var roleList = (index) => Object.values(index?.roles ?? {}).filter((r) => r && r.company).sort((a, b) => String(b.first_seen_at ?? "").localeCompare(String(a.first_seen_at ?? ""))).map((r) => ({ ...r, track: r.track ?? trackOf(r.role), profile: r.profile ?? null }));
var DECISION_COPY = (c, role) => {
  const [company, ...rest] = String(c.title ?? "").split(", ");
  return {
    id: c.id,
    kind: c.kind_label ?? "Waiting for you",
    title: c.title ?? "",
    company: role?.company ?? company ?? "",
    role: role?.role ?? rest.join(", ") ?? "",
    why: c.why ?? "",
    when: c.when ?? "",
    answers: (c.answers ?? []).map((a) => ({ label: a.label, primary: a.primary, op: a.op, reply: a.reply })),
    app_id: c.app_id ?? null,
    track: trackOf(c.title)
  };
};
function fill(reads = {}) {
  const brief = reads.brief ?? {};
  const onboarding = reads.onboarding ?? null;
  const profileIndex = reads.profiles ?? null;
  const profileList = Array.isArray(profileIndex) ? profileIndex : profileIndex?.profiles ?? [];
  const roleIndex = reads.roles ?? null;
  const list = roleList(roleIndex);
  roles = list;
  const answers = onboarding?.answers ?? {};
  person = { first: first(answers.name ?? brief?.person?.full_name ?? brief?.person?.name) };
  const flowLines = onboarding?.flow?.lines ?? [];
  const lineRows = /* @__PURE__ */ new Map();
  for (const p of profileList) lineRows.set(p.id, { id: p.id, name: p.name, kind: p.kind, covers: p.covers ?? [], from_tracks: p.from_tracks ?? [] });
  for (const r of list) {
    if (!r.profile || lineRows.has(r.profile)) continue;
    const f = flowLines.find((l) => l.id === r.profile);
    lineRows.set(r.profile, { id: r.profile, name: f?.name ?? r.profile, kind: f?.kind ?? r.track ?? "office", covers: f?.covers ?? [] });
  }
  const byTrack = new Map([...lineRows.values()].flatMap((p) => (p.from_tracks ?? []).map((t) => [t, p.id])));
  const byCover = (title) => {
    const t = String(title ?? "").toLowerCase();
    let best = null;
    for (const p of lineRows.values()) for (const c of p.covers ?? []) if (t.includes(String(c).toLowerCase()) && (!best || String(c).length > best.len)) best = { id: p.id, len: String(c).length };
    return best?.id ?? null;
  };
  roles = list.map((r) => ({ ...r, profile: r.profile ?? byTrack.get(r.track) ?? byCover(r.role) }));
  lines = [...lineRows.values()].map((p) => ({
    ...p,
    roles: roles.filter((r) => r.profile === p.id && (r.verdict === "APPLY" || r.verdict === "MAYBE"))
  }));
  const consultations = reads.today?.consultations ?? [];
  decisions = consultations.map((c) => DECISION_COPY(c, list.find((r) => r.app_id === c.app_id)));
  if (!decisions.length) {
    decisions = (reads.next?.steps ?? []).filter((s) => s.app_id && (s.state === "to_send" || s.state === "replied")).slice(0, 5).map((s) => {
      const r = list.find((x) => x.app_id === s.app_id);
      const go2 = s.state === "to_send";
      return {
        id: s.app_id,
        kind: go2 ? "Go ahead?" : "Waiting for you",
        title: [r?.company, r?.role].filter(Boolean).join(", ") || s.app_id,
        company: r?.company ?? s.app_id,
        role: r?.role ?? "",
        why: r?.why || (r?.verdict === "APPLY" ? "It matches the work you have done and the checks pass." : "It is close to your line; Hax would check a few things first."),
        when: s.due ? "By " + String(s.due).slice(0, 10) : "When you can",
        answers: go2 ? ["Send it", "Later", "Not this one"] : ["I have done it", "Remind me"],
        app_id: s.app_id,
        track: r?.track ?? "career"
      };
    });
  }
  happened = [];
  counts = reads.brief?.counts ?? reads.today?.counts ?? {};
  tracks = [];
  people = (reads.people?.contacts ?? reads.people?.people ?? []).map((p) => ({
    id: p.id,
    name: p.name ?? p.id,
    role: p.role ?? p.title ?? "",
    company: p.company ?? p.employer ?? "Unknown",
    kind: p.kind ?? "contact",
    stage: p.stage ?? null
  }));
  const view = reads.profile ?? null;
  const sections = view?.groups ?? view?.sections ?? [];
  const allFacts = sections.flatMap((s) => s.facts ?? []);
  const subset = (prefix) => allFacts.filter((f) => String(f.path ?? "").startsWith(prefix));
  const derived = [
    { id: "work", title: "Work", facts: subset("experience/") },
    { id: "built", title: "What you have built", facts: subset("project/").concat(subset("achievement/")) },
    { id: "skills", title: "Skills", facts: subset("skill/") },
    { id: "education", title: "Education", facts: subset("education/") }
  ].filter((g) => g.facts.length);
  groups = derived.length ? [...derived, ...sections] : sections;
  gaps = view?.gaps ?? [];
  bank = reads.bank ?? { entries: [] };
  accounts = reads.accounts?.accounts ?? [];
  mail = reads.mail ?? null;
  needs = reads.needs ?? null;
  foryou = reads.foryou ?? null;
  jobs = reads.jobs ?? null;
  permissions = reads.onboarding?.permissions ?? null;
  read = {
    text: view?.read?.text ?? onboarding?.read?.text ?? "",
    ...view?.read ?? {}
  };
  sideRows = list;
  summaries = reads.next?.steps ?? [];
}
function readText() {
  if (read?.text) return read.text;
  if (groups.length) {
    const facts = groups.reduce((n2, g) => n2 + (g.facts?.length ?? 0), 0);
    return `I have ${facts} things in your record and ${roles.length} roles I have read. Change anything that is wrong.`;
  }
  const n = roles.length;
  return n ? `I have read ${n} roles for you. Tell me what is wrong and I will change it.` : "Tell me about yourself, and I will start looking.";
}

// app/proto/threads.js
var slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
var firstSentence = (s = "") => (String(s).split(/(?<=\.)\s/)[0] ?? "").replace(/\.\.\.$/, ".");
var goAhead = () => decisions.filter((d) => /go ahead/i.test(d.kind));
var yourTurn = () => decisions.filter((d) => !/go ahead/i.test(d.kind));
var mailReconnectCard = () => mailNeedsReconnect(mail) ? {
  kind: "card",
  id: "mail-reconnect",
  label: "Your email",
  title: "Reconnect your email",
  sub: "Your Google sign-in has expired. Sign in again so Hax can keep reading replies and job alerts.",
  when: "When you can",
  answers: ["Reconnect", "Not now"],
  choices: [{ label: "Reconnect", op: { name: "mail_connect" } }, { label: "Not now" }],
  why: "Google sign-in lasts about a week while HaxJobs is in testing."
} : null;
function todayItems() {
  const mailCard = mailReconnectCard();
  const total = decisions.length + (mailCard ? 1 : 0);
  return [
    { kind: "say", text: total ? `${person.first}, ${total} ${total === 1 ? "thing needs" : "things need"} you.` : `${person.first}, nothing needs you right now.` },
    { kind: "time", text: "Today" },
    ...mailCard ? [mailCard] : [],
    ...goAhead().map((d) => {
      const r = roles.find((x) => x.app_id === d.app_id);
      const p = r?.posting ?? {};
      return { kind: "card", id: d.id, app_id: d.app_id, label: d.kind, title: d.company ?? r?.company, sub: d.role ?? r?.role, company: d.company ?? r?.company, role: d.role ?? r?.role, when: d.when, answers: ["Get it ready", "Not now"], choices: d.kind === "Go ahead?" ? [{ label: "Get it ready", op: { name: "walk_application", app_id: d.app_id } }, { label: "Not now", op: { name: "later", app_id: d.app_id } }] : d.answers.map((a) => ({ ...a })), why: d.why, url: r?.url, score: r?.score, verdict: r?.verdict, location: p.location, workplace: p.workplace, employment: p.employment, posted_at: p.posted_at, first_seen_at: r?.first_seen_at, profile: r?.profile, to: d.app_id ? `/t/${d.app_id}` : null };
    }),
    ...yourTurn().map((d) => ({ kind: "card", id: d.id, app_id: d.app_id, label: d.kind, title: d.title.replace(/\s*\(.*?\)/, "").replace(/ about .*/, ""), sub: (d.title.match(/about (.*)/) ?? [])[1] ?? "", when: d.when, answers: d.answers.map((a) => a.label ?? a), choices: d.answers.map((a) => ({ ...a })), why: d.why, to: d.app_id ? `/t/${d.app_id}` : null }))
  ];
}
var today = { id: "today", title: "Today", get items() {
  return todayItems();
} };
function roleCards(ids = []) {
  const want = new Set(ids);
  return roles.filter((r) => !want.size || want.has(r.app_id)).slice(0, 8).map((r) => ({ id: r.app_id, title: r.company, sub: r.role, verdict: r.verdict, to: `/t/${r.app_id}` }));
}
function roleThread(appId) {
  const r = roles.find((x) => x.app_id === appId);
  if (!r) return null;
  const d = decisions.find((x) => x.app_id === appId);
  return {
    id: appId,
    title: r.company,
    items: [
      { kind: "say", text: `${r.role} at ${r.company}.` },
      ...r.first_seen_at ? [{ kind: "time", text: (/* @__PURE__ */ new Date(`${r.first_seen_at}T09:00:00Z`)).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) }] : [],
      { kind: "action", icon: "search", text: "Found it", body: { kind: "note", text: r.url ? "On the employer\u2019s own site." : "In the search." } },
      { kind: "action", icon: "check", text: r.verdict === "SKIP" ? "Not for you" : "It fits", body: { kind: "note", text: firstSentence(d?.why) || (r.verdict === "SKIP" ? "It needs something you have not got." : "It matches work you have done.") } },
      ...r.verdict !== "SKIP" ? [{ kind: "action", icon: "doc", text: "Got it ready", body: { kind: "fields", rows: [["CV", "Your main CV, tailored"], ["Right to work", "Yes"], ["Start", "When you can"], ["Salary", "Open to discussion"]] } }] : [],
      ...d ? [{ kind: "time", text: "Waiting for you" }, { kind: "card", id: d.id, app_id: d.app_id, label: d.kind, title: d.company, sub: d.role, when: d.when, answers: d.answers.map((a) => a.label ?? a) }] : []
    ]
  };
}
var short = (c) => String(c).replace(/ NHS Trust$/, "").replace(/ \(.*\)$/, "");
var decided = () => new Set(decisions.map((d) => d.app_id));
var listRow = (r) => ({ id: r.app_id, title: short(r.company), sub: r.role, date: r.first_seen_at, track: r.track });
var lists = {
  waiting: { title: "Waiting to hear", empty: "Nothing waiting.", action: null, rows: roles.filter((r) => r.verdict === "APPLY" && !decided().has(r.app_id)).slice(0, 81).map(listRow) },
  saved: { title: "Saved", empty: "Nothing saved.", action: "Apply now", rows: roles.filter((r) => r.verdict === "MAYBE").slice(0, 21).map(listRow) },
  bin: { title: "Bin", empty: "The bin is empty.", action: "Bring back", rows: roles.filter((r) => r.verdict === "SKIP").slice(0, 48).map(listRow) }
};
function personThread(id) {
  const ps = people.filter((p) => slug(p.company) === id);
  if (!ps.length) return null;
  const company = ps[0].company;
  return {
    id: `p-${id}`,
    title: company,
    items: [
      { kind: "say", text: `${ps.length === 1 ? "One person" : `${ps.length} people`} at ${company} worth knowing.` },
      { kind: "time", text: "Found this week" },
      ...ps.map((p) => ({ kind: "action", icon: "person", text: p.role, body: { kind: "note", text: p.kind === "hiring_manager" ? "Likely hires for the role you applied to." : "Works on the team you applied to." } }))
    ]
  };
}

// app/proto/ListPage.jsx
var weekOf = (d) => {
  if (!d || Number.isNaN(Date.parse(d))) return "Earlier";
  const days = Math.floor((Date.parse("2026-12-11") - Date.parse(d)) / 864e5);
  if (days < 7) return "This week";
  if (days < 14) return "Last week";
  return new Date(d).toLocaleDateString("en-GB", { month: "long" });
};
function ListPage({ id: given, bare }) {
  const { id: param } = useParams();
  const id = given ?? param;
  const nav = useNavigate();
  const list = lists[id];
  const [q, setQ] = (0, import_react2.useState)("");
  const [gone, setGone] = (0, import_react2.useState)({});
  const [toast, setToast] = (0, import_react2.useState)(null);
  const rows = (0, import_react2.useMemo)(() => (list?.rows ?? []).filter((r) => !gone[r.id] && (!q || `${r.title} ${r.sub}`.toLowerCase().includes(q.toLowerCase()))), [list, q, gone]);
  if (!list) return /* @__PURE__ */ import_react2.default.createElement("div", { className: "hx-list" }, /* @__PURE__ */ import_react2.default.createElement("p", { className: "hx-say" }, "That list isn't here."));
  const byWeek = [...rows].sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? ""))).reduce((m, r) => ((m[weekOf(r.date)] ??= []).push(r), m), {});
  const act = (r) => {
    setGone({ ...gone, [r.id]: true });
    setToast({ r, text: `${r.title}: ${list.action === "Bring back" ? "brought back" : "Hax is getting it ready"}` });
    setTimeout(() => setToast((t) => t?.r === r ? null : t), 3500);
  };
  return /* @__PURE__ */ import_react2.default.createElement("div", { className: bare ? "" : "hx-list" }, /* @__PURE__ */ import_react2.default.createElement("div", { className: "hx-list-head" }, !bare && /* @__PURE__ */ import_react2.default.createElement("h1", null, list.title), /* @__PURE__ */ import_react2.default.createElement("span", { className: "hx-side-count" }, rows.length), /* @__PURE__ */ import_react2.default.createElement("span", { className: "grow" }), /* @__PURE__ */ import_react2.default.createElement("input", { className: "hx-you-search", placeholder: "Search", value: q, onChange: (e) => setQ(e.target.value), style: { margin: 0, width: 220 } })), !rows.length && /* @__PURE__ */ import_react2.default.createElement("p", { className: "muted" }, q ? "Nothing matches." : list.empty), Object.entries(byWeek).map(([wk, rs]) => /* @__PURE__ */ import_react2.default.createElement("section", { key: wk }, /* @__PURE__ */ import_react2.default.createElement("div", { className: "hx-time" }, wk), /* @__PURE__ */ import_react2.default.createElement(import_framer_motion.AnimatePresence, { initial: false }, rs.map((r) => /* @__PURE__ */ import_react2.default.createElement(import_framer_motion.motion.div, { key: r.id, layout: true, exit: { opacity: 0, height: 0, x: 24 }, transition: { duration: 0.2 }, className: "hx-list-row" }, /* @__PURE__ */ import_react2.default.createElement("button", { className: "hx-list-main", onClick: () => nav(`/t/${r.id}`) }, /* @__PURE__ */ import_react2.default.createElement("span", { className: "hx-tile" }, r.title[0]), /* @__PURE__ */ import_react2.default.createElement("span", { className: "hx-side-text" }, /* @__PURE__ */ import_react2.default.createElement("span", { className: "hx-side-line ellipsis" }, r.title), /* @__PURE__ */ import_react2.default.createElement("span", { className: "hx-side-sub ellipsis" }, r.sub)), /* @__PURE__ */ import_react2.default.createElement("span", { className: "hx-side-meta" }, r.track === "hands" ? "Hands-on" : "Career")), list.action && /* @__PURE__ */ import_react2.default.createElement("button", { className: "btn small", onClick: () => act(r) }, list.action)))))), /* @__PURE__ */ import_react2.default.createElement(import_framer_motion.AnimatePresence, null, toast && /* @__PURE__ */ import_react2.default.createElement(import_framer_motion.motion.div, { className: "hx-toast", initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: 12 } }, /* @__PURE__ */ import_react2.default.createElement("span", { className: "grow" }, toast.text), /* @__PURE__ */ import_react2.default.createElement("button", { className: "link", onClick: () => {
    const { [toast.r.id]: _, ...rest } = gone;
    setGone(rest);
    setToast(null);
  } }, "Undo"))));
}

// app/proto/LinePage.jsx
var import_react5 = __toESM(require("react"), 1);
var import_framer_motion3 = require("framer-motion");

// app/proto/Thread.jsx
var import_react4 = __toESM(require("react"), 1);
var import_framer_motion2 = require("framer-motion");

// app/markdown.jsx
var import_react3 = __toESM(require("react"), 1);
var TICK = String.fromCharCode(96);
var SAFE = /^(https?:|mailto:|#)/i;
var safeHref = (href) => SAFE.test(String(href ?? "").trim()) ? String(href).trim() : null;
function Inline({ text }) {
  const source = String(text ?? "");
  const out = [];
  let at = 0;
  let key = 0;
  const re = new RegExp("(" + TICK + "[^" + TICK + "\\n]+" + TICK + "|\\*\\*[^*\\n]+\\*\\*|\\*[^*\\n]+\\*|_[^_\\n]+_|\\[[^\\]\\n]+\\]\\([^)\\n]+\\))", "g");
  let m;
  while (m = re.exec(source)) {
    if (m.index > at) out.push(source.slice(at, m.index));
    const token = m[0];
    if (token.startsWith(TICK)) out.push(/* @__PURE__ */ import_react3.default.createElement("code", { key: key++, className: "hx-md-code" }, token.slice(1, -1)));
    else if (token.startsWith("**")) out.push(/* @__PURE__ */ import_react3.default.createElement("strong", { key: key++ }, token.slice(2, -2)));
    else if (token.startsWith("*") || token.startsWith("_")) out.push(/* @__PURE__ */ import_react3.default.createElement("em", { key: key++ }, token.slice(1, -1)));
    else {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      const href = link ? safeHref(link[2]) : null;
      if (href) out.push(/* @__PURE__ */ import_react3.default.createElement("a", { key: key++, href, target: "_blank", rel: "noreferrer noopener" }, link[1]));
      else out.push(token);
    }
    at = m.index + token.length;
  }
  if (at < source.length) out.push(source.slice(at));
  return out;
}
var startsBlock = (line) => new RegExp("^\\s*(" + TICK + "{3}|#{1,6}\\s+|[-*+]\\s+|\\d+[.)]\\s+|>\\s?|---|\\*\\*\\*|\\|)").test(line);
var cellsOf = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((x) => x.trim());
function parseBlocks(src) {
  const xs = String(src ?? "").replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let i = 0;
  while (i < xs.length) {
    const line = xs[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.trim().startsWith(TICK.repeat(3))) {
      const fence = line.trim().slice(3).trim().split(/\s+/);
      const code = [];
      i++;
      while (i < xs.length && xs[i].trim() !== TICK.repeat(3)) {
        code.push(xs[i]);
        i++;
      }
      if (i < xs.length) i++;
      out.push({ type: "code", lang: fence[0] || "text", meta: fence.slice(1).join(" "), code: code.join("\n") });
      continue;
    }
    const h = /^\s*(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (h) {
      out.push({ type: "heading", level: h[1].length, text: h[2] });
      i++;
      continue;
    }
    if (/^\s*(---+|\*\*\*+)\s*$/.test(line)) {
      out.push({ type: "rule" });
      i++;
      continue;
    }
    if (/^\s*>/.test(line)) {
      const quote = [];
      while (i < xs.length && /^\s*>/.test(xs[i])) {
        quote.push(xs[i].replace(/^\s*>\s?/, ""));
        i++;
      }
      out.push({ type: "quote", text: quote.join("\n") });
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < xs.length && /^\s*\|?[\s:|-]+\|?\s*$/.test(xs[i + 1])) {
      const head = cellsOf(line);
      const rows = [];
      i += 2;
      while (i < xs.length && /^\s*\|.*\|\s*$/.test(xs[i])) {
        rows.push(cellsOf(xs[i]));
        i++;
      }
      out.push({ type: "table", head, rows });
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items = [];
      while (i < xs.length && (ordered ? /^\s*\d+[.)]\s+/.test(xs[i]) : /^\s*[-*+]\s+/.test(xs[i]))) {
        items.push(xs[i].replace(/^\s*(?:[-*+]|\d+[.)])\s+/, ""));
        i++;
      }
      out.push({ type: "list", ordered, items });
      continue;
    }
    const para = [line];
    i++;
    while (i < xs.length && xs[i].trim() && !startsBlock(xs[i])) {
      para.push(xs[i]);
      i++;
    }
    out.push({ type: "paragraph", text: para.join("\n") });
  }
  return out;
}
function inlineLines(text) {
  const parts = String(text ?? "").split("\n");
  return parts.flatMap((part, i) => [/* @__PURE__ */ import_react3.default.createElement(Inline, { key: "t" + i, text: part }), i === parts.length - 1 ? null : /* @__PURE__ */ import_react3.default.createElement("br", { key: "b" + i })]);
}
function CodeBlock({ code = "", lang = "text", meta = "" }) {
  const [copied, setCopied] = (0, import_react3.useState)(false);
  const [wrap, setWrap] = (0, import_react3.useState)(false);
  const timer = (0, import_react3.useRef)(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1400);
    } catch {
    }
  };
  return /* @__PURE__ */ import_react3.default.createElement("div", { className: "hx-code" + (wrap ? " wrap" : "") }, /* @__PURE__ */ import_react3.default.createElement("div", { className: "hx-code-head" }, /* @__PURE__ */ import_react3.default.createElement("span", { className: "hx-code-lang" }, lang === "text" ? "code" : lang, meta ? /* @__PURE__ */ import_react3.default.createElement("span", { className: "hx-code-meta" }, " ", meta) : null), /* @__PURE__ */ import_react3.default.createElement("span", { className: "grow" }), /* @__PURE__ */ import_react3.default.createElement("button", { type: "button", className: "hx-code-btn", onClick: () => setWrap(!wrap) }, wrap ? "No wrap" : "Wrap"), /* @__PURE__ */ import_react3.default.createElement("button", { type: "button", className: "hx-code-btn", onClick: copy }, copied ? "Copied" : "Copy")), /* @__PURE__ */ import_react3.default.createElement("pre", null, /* @__PURE__ */ import_react3.default.createElement("code", null, code)));
}
function Markdown({ text = "", compact = false }) {
  const blocks = (0, import_react3.useMemo)(() => parseBlocks(text), [text]);
  if (!text || !String(text).trim()) return null;
  return /* @__PURE__ */ import_react3.default.createElement("div", { className: "hx-md" + (compact ? " compact" : "") }, blocks.map((b, i) => {
    if (b.type === "code") return /* @__PURE__ */ import_react3.default.createElement(CodeBlock, { key: i, code: b.code, lang: b.lang, meta: b.meta });
    if (b.type === "heading") {
      const Tag = "h" + Math.min(6, Math.max(2, b.level));
      return /* @__PURE__ */ import_react3.default.createElement(Tag, { key: i, className: "hx-md-heading" }, inlineLines(b.text));
    }
    if (b.type === "rule") return /* @__PURE__ */ import_react3.default.createElement("hr", { key: i, className: "hx-md-rule" });
    if (b.type === "quote") return /* @__PURE__ */ import_react3.default.createElement("blockquote", { key: i, className: "hx-md-quote" }, inlineLines(b.text));
    if (b.type === "table") return /* @__PURE__ */ import_react3.default.createElement("div", { key: i, className: "hx-md-tablewrap" }, /* @__PURE__ */ import_react3.default.createElement("table", { className: "hx-md-table" }, /* @__PURE__ */ import_react3.default.createElement("thead", null, /* @__PURE__ */ import_react3.default.createElement("tr", null, b.head.map((h, n) => /* @__PURE__ */ import_react3.default.createElement("th", { key: n }, inlineLines(h))))), /* @__PURE__ */ import_react3.default.createElement("tbody", null, b.rows.map((row, n) => /* @__PURE__ */ import_react3.default.createElement("tr", { key: n }, row.map((cell, m) => /* @__PURE__ */ import_react3.default.createElement("td", { key: m }, inlineLines(cell))))))));
    if (b.type === "list") {
      const Tag = b.ordered ? "ol" : "ul";
      return /* @__PURE__ */ import_react3.default.createElement(Tag, { key: i, className: "hx-md-list" }, b.items.map((item, n) => /* @__PURE__ */ import_react3.default.createElement("li", { key: n }, inlineLines(item))));
    }
    return /* @__PURE__ */ import_react3.default.createElement("p", { key: i, className: "hx-md-p" }, inlineLines(b.text));
  }));
}

// app/composer.js
var ORDERED = /^(\s*)(\d+)([.)])\s+(.*)$/;
var BULLET = /^(\s*)([-*+])\s+(.*)$/;
var QUOTE = /^(\s*)>\s?(.*)$/;
function lineAt(text, caret) {
  const value = String(text ?? "");
  const at = Math.max(0, Math.min(Number(caret ?? value.length), value.length));
  const start = value.lastIndexOf("\n", at - 1) + 1;
  return { start, line: value.slice(start, at) };
}
function continueLine(text, caret) {
  const value = String(text ?? "");
  const at = Math.max(0, Math.min(Number(caret ?? value.length), value.length));
  const { start, line } = lineAt(value, at);
  const ordered = ORDERED.exec(line);
  if (ordered) {
    const [, indent, number, sep, body] = ordered;
    if (!body.trim()) return { text: value.slice(0, start) + value.slice(at), caret: start, inserted: "" };
    return { text: value.slice(0, at) + "\n" + indent + (Number(number) + 1) + sep + " " + value.slice(at), caret: at + 1 + indent.length + String(Number(number) + 1).length + 2, inserted: "next-number" };
  }
  const bullet = BULLET.exec(line);
  if (bullet) {
    const [, indent, mark, body] = bullet;
    if (!body.trim()) return { text: value.slice(0, start) + value.slice(at), caret: start, inserted: "" };
    return { text: value.slice(0, at) + "\n" + indent + mark + " " + value.slice(at), caret: at + 1 + indent.length + 2, inserted: "next-bullet" };
  }
  const quote = QUOTE.exec(line);
  if (quote) {
    const [, indent, body] = quote;
    if (!body.trim()) return { text: value.slice(0, start) + value.slice(at), caret: start, inserted: "" };
    return { text: value.slice(0, at) + "\n" + indent + "> " + value.slice(at), caret: at + 1 + indent.length + 2, inserted: "next-quote" };
  }
  return { text: value.slice(0, at) + "\n" + value.slice(at), caret: at + 1, inserted: "" };
}
function indentAt(text, start, end) {
  const value = String(text ?? "");
  const a = Math.max(0, Math.min(Number(start ?? 0), value.length));
  const b = Math.max(a, Math.min(Number(end ?? a), value.length));
  if (a === b) return { text: value.slice(0, a) + "  " + value.slice(a), start: a + 2, end: a + 2 };
  const lineStart = value.lastIndexOf("\n", a - 1) + 1;
  const block = value.slice(lineStart, b).split("\n").map((line) => "  " + line).join("\n");
  return { text: value.slice(0, lineStart) + block + value.slice(b), start: a + 2, end: b + 2 * value.slice(lineStart, b).split("\n").length };
}
function outdentAt(text, start) {
  const value = String(text ?? "");
  const a = Math.max(0, Math.min(Number(start ?? 0), value.length));
  const lineStart = value.lastIndexOf("\n", a - 1) + 1;
  const head = value.slice(lineStart);
  if (head.startsWith("  ")) return { text: value.slice(0, lineStart) + head.slice(2), caret: Math.max(lineStart, a - 2) };
  if (head.startsWith(" ")) return { text: value.slice(0, lineStart) + head.slice(1), caret: Math.max(lineStart, a - 1) };
  return { text: value, caret: a };
}

// app/proto/Thread.jsx
var enter = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.22, ease: [0.2, 0.7, 0.2, 1] } };
function Thread({ thread, onSend, onCard, renderSlot }) {
  const [extra, setExtra] = (0, import_react4.useState)([]);
  const end = (0, import_react4.useRef)();
  const col = (0, import_react4.useRef)();
  (0, import_react4.useEffect)(() => {
    setExtra([]);
  }, [thread.id]);
  (0, import_react4.useEffect)(() => {
    const c = col.current;
    if (c) c.scrollTop = c.scrollHeight;
  }, [extra.length, thread.id, thread.items.length]);
  const send = (text) => {
    if (onSend) {
      onSend(text);
      return;
    }
    setExtra((x) => [...x, { kind: "you", text, key: Date.now() }, { kind: "live", title: "Looking into it", steps: ["Reading your message"], key: Date.now() + 1 }]);
  };
  return /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-thread" }, /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-col", ref: col }, thread.items.map((it, n) => /* @__PURE__ */ import_react4.default.createElement(Item, { key: `${thread.id}-${n}`, it, n, onAnswer: onCard, onSend: send, activeDeck: n === thread.items.reduce((last, x, i) => x.kind === "view" && x.lang === "deck" ? i : last, -1) })), extra.map((it) => /* @__PURE__ */ import_react4.default.createElement(Item, { key: it.key, it, n: 0 })), /* @__PURE__ */ import_react4.default.createElement("div", { ref: end, style: { height: 1 } })), /* @__PURE__ */ import_react4.default.createElement(Composer, { onSend: send, renderSlot }));
}
function Item({ it, n, onAnswer, onSend, activeDeck = true }) {
  const delay = { ...enter, transition: { ...enter.transition, delay: Math.min(n, 12) * 0.03 } };
  if (it.kind === "say") return /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.div, { ...delay, className: "hx-say-wrap" }, /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-say", "data-tell": true }, /* @__PURE__ */ import_react4.default.createElement(Markdown, { text: it.text })), /* @__PURE__ */ import_react4.default.createElement(MessageTools, { text: it.copyText, side: "left" }));
  if (it.kind === "error") return /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.div, { ...delay, className: "hx-say hx-error", role: "alert" }, it.text);
  if (it.kind === "time") return /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.div, { ...delay, className: "hx-time" }, it.text);
  if (it.kind === "you") return /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.div, { ...enter, className: "hx-you-wrap" }, /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-you" }, /* @__PURE__ */ import_react4.default.createElement("span", null, it.text)), /* @__PURE__ */ import_react4.default.createElement(MessageTools, { text: it.copyText, side: "right" }));
  if (it.kind === "action") return /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.div, { ...delay }, /* @__PURE__ */ import_react4.default.createElement(Action2, { it }));
  if (it.kind === "live") return /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.div, { ...delay }, /* @__PURE__ */ import_react4.default.createElement(Live, { it }));
  if (it.kind === "browser") return /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.div, { ...delay }, /* @__PURE__ */ import_react4.default.createElement(BrowserView, { status: it.browser }));
  if (it.kind === "view") return /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.div, { ...delay }, /* @__PURE__ */ import_react4.default.createElement(FenceView, { it, onAnswer, onSend, active: activeDeck }));
  if (it.kind === "deck") return /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.div, { ...delay }, /* @__PURE__ */ import_react4.default.createElement(Deck, { cards: it.cards, onAnswer }));
  if (it.kind === "card") return /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.div, { ...delay }, /* @__PURE__ */ import_react4.default.createElement(Card, { it, onAnswer }));
  return null;
}
function Action2({ it }) {
  const [open, setOpen] = (0, import_react4.useState)(false);
  const nav = useNavigate();
  return /* @__PURE__ */ import_react4.default.createElement("div", { className: `hx-action ${open ? "open" : ""}` }, /* @__PURE__ */ import_react4.default.createElement("button", { className: "hx-action-head", onClick: () => setOpen(!open), "aria-expanded": open }, /* @__PURE__ */ import_react4.default.createElement(Icon, { name: it.icon }), /* @__PURE__ */ import_react4.default.createElement("span", { className: "grow" }, it.text), /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.span, { animate: { rotate: open ? 90 : 0 }, transition: { duration: 0.18 }, className: "hx-chev" }, /* @__PURE__ */ import_react4.default.createElement(Icon, { name: "chev" }))), /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.AnimatePresence, { initial: false }, open && /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.div, { key: "body", initial: { height: 0, opacity: 0 }, animate: { height: "auto", opacity: 1 }, exit: { height: 0, opacity: 0 }, transition: { duration: 0.22, ease: [0.2, 0.7, 0.2, 1] }, style: { overflow: "hidden" } }, /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-action-body", "data-tell": true }, it.body.kind === "note" && /* @__PURE__ */ import_react4.default.createElement("p", null, it.body.text), it.body.kind === "fields" && it.body.rows.map(([k, v]) => /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-field", key: k }, /* @__PURE__ */ import_react4.default.createElement("span", null, k), /* @__PURE__ */ import_react4.default.createElement("span", null, v))), it.body.kind === "list" && it.body.rows.map((r, i) => /* @__PURE__ */ import_react4.default.createElement(ToolRow, { key: r.id, row: r, nav, delay: i * 0.02 }))))));
}
async function copyTextToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
  }
  try {
    const box = document.createElement("textarea");
    box.value = text;
    box.setAttribute("readonly", "");
    box.style.position = "fixed";
    box.style.left = "-9999px";
    document.body.appendChild(box);
    box.select();
    const ok = document.execCommand("copy");
    box.remove();
    return ok;
  } catch {
    return false;
  }
}
function CopyButton({ text, label = "Copy message" }) {
  const [done, setDone] = (0, import_react4.useState)(false);
  const [failed, setFailed] = (0, import_react4.useState)(false);
  const timer = (0, import_react4.useRef)(null);
  if (!text) return null;
  const copy = async () => {
    const ok = await copyTextToClipboard(String(text));
    setDone(ok);
    setFailed(!ok);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setDone(false);
      setFailed(false);
    }, 1600);
  };
  return /* @__PURE__ */ import_react4.default.createElement("button", { type: "button", className: "hx-copy" + (done ? " done" : "") + (failed ? " failed" : ""), onClick: copy, "aria-label": done ? "Copied" : failed ? "Could not copy" : label, title: done ? "Copied" : failed ? "Could not copy" : label }, /* @__PURE__ */ import_react4.default.createElement(Icon, { name: done ? "check" : "copy", size: 14 }));
}
function MessageTools({ text, side = "left" }) {
  if (!text) return null;
  return /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-msg-tools " + side }, /* @__PURE__ */ import_react4.default.createElement(CopyButton, { text, label: side === "right" ? "Copy your message" : "Copy response" }));
}
function ToolRow({ row, nav, delay = 0 }) {
  const [open, setOpen] = (0, import_react4.useState)(false);
  const detail = String(row.detail ?? "").trim();
  return /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-toolrow" }, /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.button, { initial: { opacity: 0, x: -4 }, animate: { opacity: row.quiet ? 0.5 : 1, x: 0 }, transition: { delay }, className: "hx-listrow", onClick: () => detail ? setOpen(!open) : row.to && nav(row.to) }, /* @__PURE__ */ import_react4.default.createElement("span", { className: "ellipsis", style: { width: 170 } }, row.title), /* @__PURE__ */ import_react4.default.createElement("span", { className: "grow ellipsis muted" }, row.sub), detail ? /* @__PURE__ */ import_react4.default.createElement("span", { className: "hx-tool-chev" + (open ? " open" : "") }, /* @__PURE__ */ import_react4.default.createElement(Icon, { name: "chev" })) : null), open && detail ? /* @__PURE__ */ import_react4.default.createElement("pre", { className: "hx-tool-detail" }, detail) : null);
}
function Live({ it }) {
  const [seconds, setSeconds] = (0, import_react4.useState)(0);
  (0, import_react4.useEffect)(() => {
    const t = setInterval(() => setSeconds((n) => n + 1), 1e3);
    return () => clearInterval(t);
  }, []);
  const steps = (it.steps?.length ? it.steps : ["Reading your message"]).slice(-6);
  return /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-live" }, /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-live-mark", "aria-hidden": "true" }), /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-live-copy" }, /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-live-head" }, /* @__PURE__ */ import_react4.default.createElement("span", { className: "hx-live-title" }, it.title || "Hax is working"), /* @__PURE__ */ import_react4.default.createElement("span", { className: "hx-live-time" }, seconds, "s")), /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-live-steps" }, steps.map((step, i) => {
    const last = i === steps.length - 1;
    return /* @__PURE__ */ import_react4.default.createElement("div", { key: `${step}-${i}`, className: `hx-live-step ${last ? "now" : "done"}` }, /* @__PURE__ */ import_react4.default.createElement("span", { className: "hx-live-dot" }), /* @__PURE__ */ import_react4.default.createElement("span", { className: "hx-live-word" }, step));
  }))));
}
function BrowserView({ status }) {
  const [open, setOpen] = (0, import_react4.useState)(status?.status === "working" || status?.status === "waiting" || status?.status === "blocked" || status?.status === "stopped");
  if (!status?.active) return null;
  const label = status.status === "working" ? "Working" : status.status === "waiting" ? "Waiting for you" : status.status === "blocked" ? "Stopped" : status.status === "stopped" ? "Stopped by you" : "Idle";
  const actions = [...status.actions ?? []].reverse().slice(0, 7);
  return /* @__PURE__ */ import_react4.default.createElement("div", { className: `hx-bview ${status.status}` }, /* @__PURE__ */ import_react4.default.createElement("button", { type: "button", className: "hx-bview-head", onClick: () => setOpen(!open), "aria-expanded": open }, /* @__PURE__ */ import_react4.default.createElement("span", { className: "dot" }), /* @__PURE__ */ import_react4.default.createElement("span", { className: "hx-bview-title" }, "Browser"), /* @__PURE__ */ import_react4.default.createElement("span", { className: "hx-bview-host" }, status.host || "HaxJobs"), /* @__PURE__ */ import_react4.default.createElement("span", { className: "grow" }), /* @__PURE__ */ import_react4.default.createElement("span", { className: "hx-bview-state" }, label), /* @__PURE__ */ import_react4.default.createElement("span", { className: `hx-chev${open ? " open" : ""}` }, /* @__PURE__ */ import_react4.default.createElement(Icon, { name: "chev" }))), /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-bview-now" }, status.action?.label ?? "No action yet", status.action?.detail ? /* @__PURE__ */ import_react4.default.createElement("span", { className: "muted" }, " \xB7 ", status.action.detail) : null), open ? /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-bview-body" }, status.page?.url ? /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-bview-page" }, status.page.url) : null, /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-bview-meta" }, /* @__PURE__ */ import_react4.default.createElement("span", null, status.human ? "Human pace" : "Fast pace"), /* @__PURE__ */ import_react4.default.createElement("span", null, status.calls, " calls"), /* @__PURE__ */ import_react4.default.createElement("span", null, status.pages || 0, " pages"), status.errors ? /* @__PURE__ */ import_react4.default.createElement("span", { className: "bad" }, status.errors, " errors") : null, status.action?.ms != null ? /* @__PURE__ */ import_react4.default.createElement("span", null, status.action.ms, "ms") : null), /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-bview-actions" }, actions.map((a, i) => /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-bview-action", key: `${a.at}-${i}` }, /* @__PURE__ */ import_react4.default.createElement("span", { className: `hx-bview-ok ${a.ok ? "ok" : "bad"}` }), /* @__PURE__ */ import_react4.default.createElement("span", { className: "hx-bview-action-label" }, a.label), a.detail ? /* @__PURE__ */ import_react4.default.createElement("span", { className: "hx-bview-action-detail muted" }, a.detail) : null, /* @__PURE__ */ import_react4.default.createElement("span", { className: "grow" }), /* @__PURE__ */ import_react4.default.createElement("span", { className: "muted" }, a.ms != null ? `${a.ms}ms` : ""), a.error ? /* @__PURE__ */ import_react4.default.createElement("span", { className: "hx-bview-error" }, a.error) : null)))) : null);
}
function FenceView({ it, onAnswer, onSend, active = true }) {
  const nav = useNavigate();
  const ids = String(it.code ?? "").split(/\s+/).filter((x) => /^\d{4}-\d{2}-\d{2}-/.test(x));
  if (it.lang === "deck") {
    if (!active) return null;
    const cards = (today.items ?? []).filter((x) => x.kind === "card" && x.app_id);
    const chosen = !it.code || it.code === "today" ? cards : cards.filter((x) => ids.includes(x.app_id) || ids.includes(x.id));
    return /* @__PURE__ */ import_react4.default.createElement(Deck, { cards: chosen, onAnswer });
  }
  if (it.lang === "schedule") return null;
  if (it.lang === "role" || it.lang === "roles") {
    const rows = roleCards(ids);
    if (!rows.length) return /* @__PURE__ */ import_react4.default.createElement("pre", { className: "hx-fence-code" }, it.code);
    return /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-fence" }, rows.map((r) => /* @__PURE__ */ import_react4.default.createElement("button", { type: "button", className: "hx-fence-row", key: r.id, onClick: () => nav(r.to) }, /* @__PURE__ */ import_react4.default.createElement("span", { className: "hx-fence-tile" }, String(r.title || "?")[0]), /* @__PURE__ */ import_react4.default.createElement("span", { className: "hx-fence-main" }, /* @__PURE__ */ import_react4.default.createElement("span", { className: "hx-fence-title" }, r.title), /* @__PURE__ */ import_react4.default.createElement("span", { className: "hx-fence-sub" }, r.sub)), /* @__PURE__ */ import_react4.default.createElement("span", { className: `hx-fence-verdict ${String(r.verdict).toLowerCase()}` }, r.verdict))));
  }
  if (it.lang === "choice") {
    const lines2 = String(it.code ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
    const question = lines2.find((x) => !x.startsWith("- ")) ?? "";
    const answers = lines2.filter((x) => x.startsWith("- ")).map((x) => x.slice(2).trim());
    if (!answers.length) return /* @__PURE__ */ import_react4.default.createElement("pre", { className: "hx-fence-code" }, it.code);
    return /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-fence hx-choice" }, question ? /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-choice-q" }, question) : null, /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-choice-btns" }, answers.map((a) => /* @__PURE__ */ import_react4.default.createElement("button", { type: "button", className: "btn small", key: a, onClick: () => onSend?.(a) }, a))));
  }
  return /* @__PURE__ */ import_react4.default.createElement("pre", { className: "hx-fence-code" }, it.code);
}
var DECK_KEY = "haxjobs.deck.v2";
var dayKey = () => (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
var readGone = () => {
  try {
    const all = JSON.parse(globalThis.localStorage?.getItem(DECK_KEY) ?? "{}");
    return all[dayKey()] ?? {};
  } catch {
    return {};
  }
};
var writeGone = (gone) => {
  try {
    const all = JSON.parse(globalThis.localStorage?.getItem(DECK_KEY) ?? "{}");
    all[dayKey()] = gone;
    globalThis.localStorage?.setItem(DECK_KEY, JSON.stringify(all));
  } catch {
  }
};
function Deck({ cards = [], onAnswer }) {
  const [gone, setGone] = (0, import_react4.useState)(readGone);
  const [last, setLast] = (0, import_react4.useState)(null);
  const left = cards.filter((c) => !gone[c.id]);
  const answer2 = (it, choice) => {
    const next = { ...gone, [it.id]: true };
    setGone(next);
    writeGone(next);
    setLast({ it, label: choice?.label ?? String(choice) });
    onAnswer?.(it, choice);
  };
  return /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-deck" }, /* @__PURE__ */ import_react4.default.createElement("div", { className: "dk" }, /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.AnimatePresence, null, left.slice(0, 4).reverse().map((it, i, arr) => {
    const depth = arr.length - 1 - i;
    return /* @__PURE__ */ import_react4.default.createElement(DeckCard, { key: it.id, it, depth, top: depth === 0, onAnswer: (choice) => answer2(it, choice) });
  })), !left.length && /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-deck-empty" }, /* @__PURE__ */ import_react4.default.createElement(Icon, { name: "check" }), /* @__PURE__ */ import_react4.default.createElement("span", null, "That's all for now. I will bring the next one here."))), /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-deck-foot" }, /* @__PURE__ */ import_react4.default.createElement("span", { className: "muted" }, left.length ? `${left.length} waiting` : "Waiting for you"), /* @__PURE__ */ import_react4.default.createElement("span", { className: "grow" }), last ? /* @__PURE__ */ import_react4.default.createElement("span", { className: "hx-deck-receipt" }, last.it.company ?? last.it.title ?? "Card", ": ", last.label) : /* @__PURE__ */ import_react4.default.createElement("span", { className: "muted" }, "Swipe right for the first answer, left for the second")));
}
function DeckCard({ it, depth, top, onAnswer }) {
  const nav = useNavigate();
  const x = (0, import_framer_motion2.useMotionValue)(0);
  const y = (0, import_framer_motion2.useMotionValue)(0);
  const rotate = (0, import_framer_motion2.useTransform)(x, [-240, 240], [-6, 6]);
  const yes = (0, import_framer_motion2.useTransform)(x, [30, 120], [0, 1]);
  const no = (0, import_framer_motion2.useTransform)(x, [-120, -30], [1, 0]);
  const [peek, setPeek] = (0, import_react4.useState)(false);
  const moved = (0, import_react4.useRef)(false);
  const choices = (it.choices ?? it.answers ?? ["Open"]).map((a) => typeof a === "string" ? { label: a } : a);
  const label = (a) => a?.label ?? String(a ?? "");
  const pick = (choice) => onAnswer?.(choice);
  (0, import_react4.useEffect)(() => {
    if (!top) return void 0;
    const k = (e) => {
      if (e.key === "ArrowRight") pick(choices[0]);
      if (e.key === "ArrowLeft") pick(choices[1] ?? choices[0]);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });
  return /* @__PURE__ */ import_react4.default.createElement(
    import_framer_motion2.motion.div,
    {
      className: "dk-slot",
      style: { zIndex: 10 - depth, pointerEvents: top ? "auto" : "none" },
      initial: { scale: 0.94, opacity: 0, y: 16 },
      animate: { scale: 1 - depth * 0.035, opacity: 1 - depth * 0.14, y: depth * 10 },
      transition: { type: "spring", stiffness: 380, damping: 32 }
    },
    /* @__PURE__ */ import_react4.default.createElement(
      import_framer_motion2.motion.div,
      {
        className: "dk-card",
        style: { x, y, rotate },
        drag: top,
        dragSnapToOrigin: true,
        dragElastic: 0.6,
        onDragStart: () => {
          moved.current = true;
        },
        onDragEnd: (e, info) => {
          if (info.offset.x > 110 || info.velocity.x > 600) pick(choices[0]);
          else if (info.offset.x < -110 || info.velocity.x < -600) pick(choices[1] ?? choices[0]);
          else (0, import_framer_motion2.animate)(x, 0, { duration: 0.18 });
          setTimeout(() => {
            moved.current = false;
          }, 50);
        },
        onClick: () => {
          if (!moved.current && it.to) nav(it.to);
        },
        onHoverStart: () => top && setPeek(true),
        onHoverEnd: () => setPeek(false)
      },
      /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.span, { className: "dk-tag yes", style: { opacity: yes } }, label(choices[0])),
      /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.span, { className: "dk-tag no", style: { opacity: no } }, label(choices[1] ?? choices[0])),
      /* @__PURE__ */ import_react4.default.createElement("div", { className: "row", style: { marginBottom: 6 } }, /* @__PURE__ */ import_react4.default.createElement("span", { className: "dot" }), /* @__PURE__ */ import_react4.default.createElement("span", { className: "label grow" }, it.label ?? "Waiting for you"), /* @__PURE__ */ import_react4.default.createElement("span", { className: "muted", style: { fontSize: 12, textAlign: "right" } }, it.posted_at || it.first_seen_at ? `Seen ${new Date(it.posted_at || it.first_seen_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : it.when)),
      /* @__PURE__ */ import_react4.default.createElement("div", { className: "dk-co" }, it.company ?? it.title, it.url ? /* @__PURE__ */ import_react4.default.createElement("a", { className: "dk-ext", href: it.url, target: "_blank", rel: "noreferrer noopener", onClick: (e) => e.stopPropagation(), "aria-label": "Open the advert" }, /* @__PURE__ */ import_react4.default.createElement(Icon, { name: "external", size: 14 })) : null),
      /* @__PURE__ */ import_react4.default.createElement("div", { className: "dk-role" }, it.role ?? it.sub),
      /* @__PURE__ */ import_react4.default.createElement("div", { className: "dk-meta" }, it.score ? /* @__PURE__ */ import_react4.default.createElement("span", { className: "dk-score" }, it.score, "% fit") : null, it.workplace ? /* @__PURE__ */ import_react4.default.createElement("span", null, it.workplace) : null, it.location ? /* @__PURE__ */ import_react4.default.createElement("span", null, it.location) : null, it.employment ? /* @__PURE__ */ import_react4.default.createElement("span", null, it.employment) : null, it.salary ? /* @__PURE__ */ import_react4.default.createElement("span", null, it.salary) : null, lines.find((l) => l.id === it.profile)?.name ? /* @__PURE__ */ import_react4.default.createElement("span", null, lines.find((l) => l.id === it.profile)?.name) : null),
      /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.AnimatePresence, null, peek && /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.div, { className: "dk-peek", initial: { height: 0, opacity: 0 }, animate: { height: "auto", opacity: 1 }, exit: { height: 0, opacity: 0 } }, /* @__PURE__ */ import_react4.default.createElement("div", { className: "st-mini" }, /* @__PURE__ */ import_react4.default.createElement("span", null, "Why"), /* @__PURE__ */ import_react4.default.createElement("span", null, it.why || "It matches work you have done")))),
      /* @__PURE__ */ import_react4.default.createElement("div", { className: "dk-btns" }, choices.slice(0, 2).map((choice, n) => /* @__PURE__ */ import_react4.default.createElement("button", { key: label(choice), className: `btn small ${n === 0 ? "primary" : "quiet"}`, onClick: (e) => {
        e.stopPropagation();
        pick(choice);
      } }, label(choice))))
    )
  );
}
function Card({ it, onAnswer }) {
  const [said, setSaid] = (0, import_react4.useState)(null);
  const [failed, setFailed] = (0, import_react4.useState)(null);
  const nav = useNavigate();
  const time = (/* @__PURE__ */ new Date()).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const choices = (it.choices ?? it.answers ?? []).map((a) => typeof a === "string" ? { label: a } : a);
  const pick = (choice) => {
    const label = choice?.label ?? "";
    setFailed(null);
    setSaid(label);
    const out = onAnswer?.(it, choice);
    if (out && typeof out.then === "function") {
      out.then((res) => {
        if (res?.ok === false) {
          setSaid(null);
          setFailed(res.error || "That did not finish. Try again when you can.");
        }
      }).catch(() => {
        setSaid(null);
        setFailed("That did not finish. Try again when you can.");
      });
    }
  };
  return /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.AnimatePresence, { mode: "popLayout", initial: false }, said ? /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.div, { key: "receipt", layout: true, initial: { opacity: 0, scale: 0.98 }, animate: { opacity: 1, scale: 1 }, className: "hx-receipt" }, /* @__PURE__ */ import_react4.default.createElement(Icon, { name: "check" }), /* @__PURE__ */ import_react4.default.createElement("span", { className: "grow" }, it.title, ": ", said), /* @__PURE__ */ import_react4.default.createElement("span", { className: "muted" }, time), /* @__PURE__ */ import_react4.default.createElement("button", { className: "link", onClick: () => setSaid(null) }, "Undo")) : /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.div, { key: "card", layout: true, exit: { opacity: 0, scale: 0.98, height: 0 }, transition: { duration: 0.2 }, className: "hx-card" }, /* @__PURE__ */ import_react4.default.createElement("div", { className: "row", style: { marginBottom: 8 } }, /* @__PURE__ */ import_react4.default.createElement("span", { className: "dot" }), /* @__PURE__ */ import_react4.default.createElement("span", { className: "label grow" }, it.label), /* @__PURE__ */ import_react4.default.createElement("span", { className: "muted", style: { fontSize: 13 } }, it.when)), /* @__PURE__ */ import_react4.default.createElement("button", { className: "hx-card-title", onClick: () => it.to && nav(it.to), disabled: !it.to }, /* @__PURE__ */ import_react4.default.createElement("span", null, it.title), it.sub && /* @__PURE__ */ import_react4.default.createElement("span", { className: "muted" }, it.sub)), /* @__PURE__ */ import_react4.default.createElement("div", { className: "row", style: { gap: 8, marginTop: 14, flexWrap: "wrap" } }, choices.map((choice, n) => /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.button, { whileTap: { scale: 0.96 }, key: choice.label ?? n, className: `btn small ${n === 0 ? "primary" : n === choices.length - 1 ? "quiet" : ""}`, onClick: () => pick(choice) }, choice.label))), failed ? /* @__PURE__ */ import_react4.default.createElement("p", { className: "hx-card-error", role: "alert" }, failed) : null));
}
function ModelSeat({ renderSlot }) {
  if (!renderSlot) return null;
  try {
    return /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-model-seat" }, renderSlot("conversation.input.model", { locked: false }));
  } catch {
    return null;
  }
}
function Composer({ onSend, renderSlot }) {
  const [v, setV] = (0, import_react4.useState)("");
  const ref = (0, import_react4.useRef)(null);
  (0, import_react4.useEffect)(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = Math.min(180, Math.max(24, el.scrollHeight)) + "px";
  }, [v]);
  const send = () => {
    const text = v.trim();
    if (!text) return;
    onSend(text);
    setV("");
  };
  const place = (next, caret) => {
    setV(next);
    requestAnimationFrame(() => {
      const el = ref.current;
      el?.focus?.();
      el?.setSelectionRange?.(caret, caret);
    });
  };
  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
      return;
    }
    if (e.key === "Enter" && e.shiftKey) {
      e.preventDefault();
      const el = ref.current;
      const caret = el?.selectionStart ?? v.length;
      const next = continueLine(v, caret);
      place(next.text, next.caret);
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const el = ref.current;
      const start = el?.selectionStart ?? v.length;
      const end = el?.selectionEnd ?? start;
      if (e.shiftKey) {
        const next = outdentAt(v, start);
        place(next.text, next.caret);
      } else {
        const next = indentAt(v, start, end);
        requestAnimationFrame(() => {
          const box = ref.current;
          box?.focus?.();
          box?.setSelectionRange?.(next.start, next.end);
        });
        setV(next.text);
      }
    }
  };
  return /* @__PURE__ */ import_react4.default.createElement("form", { className: "hx-composer hx-composer-simple", onSubmit: (e) => {
    e.preventDefault();
    send();
  } }, /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-composer-row" }, /* @__PURE__ */ import_react4.default.createElement("textarea", { ref, value: v, onChange: (e) => setV(e.target.value), onKeyDown, rows: 1, placeholder: "Tell Hax, or ask about anything", "aria-label": "Message Hax" }), /* @__PURE__ */ import_react4.default.createElement(import_framer_motion2.motion.button, { whileTap: { scale: 0.92 }, className: "hx-send", "aria-label": "Send", disabled: !v.trim() }, /* @__PURE__ */ import_react4.default.createElement(Icon, { name: "up" }))), /* @__PURE__ */ import_react4.default.createElement("div", { className: "hx-composer-meta" }, /* @__PURE__ */ import_react4.default.createElement(ModelSeat, { renderSlot })));
}

// app/proto/LinePage.jsx
function LinePage({ id: given, bare }) {
  const { id: param } = useParams();
  const id = given ?? param;
  const nav = useNavigate();
  const [all, setAll] = (0, import_react5.useState)(false);
  const line = lines.find((l) => l.id === id);
  if (!line) return /* @__PURE__ */ import_react5.default.createElement("div", { className: "hx-list" }, /* @__PURE__ */ import_react5.default.createElement("p", { className: "hx-say" }, "That line of work isn't here."));
  const cards = today.items.filter((it) => it.kind === "card" && decisions.some((d) => d.id === it.id && lineOf(d.role) === id));
  const companies = new Set(line.roles.map((r) => r.company));
  const folk = [...new Set(people.filter((p) => companies.has(p.company)).map((p) => p.company))];
  const rows = all ? line.roles : line.roles.slice(0, 8);
  return /* @__PURE__ */ import_react5.default.createElement("div", { className: bare ? "" : "hx-list" }, !bare && /* @__PURE__ */ import_react5.default.createElement("div", { className: "hx-list-head" }, /* @__PURE__ */ import_react5.default.createElement("h1", null, line.name)), /* @__PURE__ */ import_react5.default.createElement("div", { className: "hx-stats" }, /* @__PURE__ */ import_react5.default.createElement("span", null, /* @__PURE__ */ import_react5.default.createElement("b", null, line.roles.length), " open roles"), /* @__PURE__ */ import_react5.default.createElement("span", null, /* @__PURE__ */ import_react5.default.createElement("b", null, cards.length), " need you"), /* @__PURE__ */ import_react5.default.createElement("span", null, /* @__PURE__ */ import_react5.default.createElement("b", null, folk.length), " ", folk.length === 1 ? "company" : "companies", " with people")), cards.length > 0 && /* @__PURE__ */ import_react5.default.createElement(import_react5.default.Fragment, null, /* @__PURE__ */ import_react5.default.createElement("div", { className: "hx-time" }, "Needs you"), cards.map((c) => /* @__PURE__ */ import_react5.default.createElement(Card, { key: c.id, it: c }))), /* @__PURE__ */ import_react5.default.createElement("div", { className: "hx-time" }, "Roles"), !line.roles.length && /* @__PURE__ */ import_react5.default.createElement("p", { className: "muted" }, "Nothing open right now. Hax keeps looking."), /* @__PURE__ */ import_react5.default.createElement(import_framer_motion3.AnimatePresence, { initial: false }, rows.map((r, i) => /* @__PURE__ */ import_react5.default.createElement(import_framer_motion3.motion.button, { key: r.app_id, initial: { opacity: 0, y: 4 }, animate: { opacity: 1, y: 0 }, transition: { delay: Math.min(i, 8) * 0.02 }, className: "hx-list-main hx-list-row", onClick: () => nav(`/t/${r.app_id}`) }, /* @__PURE__ */ import_react5.default.createElement("span", { className: "hx-tile" }, r.company[0]), /* @__PURE__ */ import_react5.default.createElement("span", { className: "hx-side-text" }, /* @__PURE__ */ import_react5.default.createElement("span", { className: "hx-side-line ellipsis" }, r.company), /* @__PURE__ */ import_react5.default.createElement("span", { className: "hx-side-sub ellipsis" }, r.role)), /* @__PURE__ */ import_react5.default.createElement("span", { className: "hx-side-meta" }, new Date(r.first_seen_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" }))))), line.roles.length > 8 && /* @__PURE__ */ import_react5.default.createElement("button", { className: "hx-side-more", style: { paddingLeft: 10 }, onClick: () => setAll(!all) }, all ? "Fewer" : `Show all ${line.roles.length}`), folk.length > 0 && /* @__PURE__ */ import_react5.default.createElement(import_react5.default.Fragment, null, /* @__PURE__ */ import_react5.default.createElement("div", { className: "hx-time" }, "People"), /* @__PURE__ */ import_react5.default.createElement("div", { className: "row", style: { flexWrap: "wrap", gap: 8 } }, folk.map((c) => /* @__PURE__ */ import_react5.default.createElement("button", { key: c, className: "btn small", onClick: () => nav(`/p/${c.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`) }, c)))));
}

// app/proto/PeoplePage.jsx
var import_react6 = __toESM(require("react"), 1);
var import_framer_motion4 = require("framer-motion");
var slug2 = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
function PeoplePage() {
  const nav = useNavigate();
  const byCo = Object.entries(people.reduce((m, p) => ((m[p.company] ??= []).push(p), m), {}));
  return /* @__PURE__ */ import_react6.default.createElement("div", { className: "hx-list" }, /* @__PURE__ */ import_react6.default.createElement("div", { className: "hx-list-head" }, /* @__PURE__ */ import_react6.default.createElement("h1", null, "People"), /* @__PURE__ */ import_react6.default.createElement("span", { className: "hx-side-count" }, people.length)), byCo.map(([co, ps], i) => /* @__PURE__ */ import_react6.default.createElement(import_framer_motion4.motion.button, { key: co, initial: { opacity: 0, y: 4 }, animate: { opacity: 1, y: 0 }, transition: { delay: i * 0.03 }, className: "hx-list-main hx-list-row", onClick: () => nav(`/p/${slug2(co)}`) }, /* @__PURE__ */ import_react6.default.createElement("span", { className: "hx-tile" }, co[0]), /* @__PURE__ */ import_react6.default.createElement("span", { className: "hx-side-text" }, /* @__PURE__ */ import_react6.default.createElement("span", { className: "hx-side-line ellipsis" }, co), /* @__PURE__ */ import_react6.default.createElement("span", { className: "hx-side-sub ellipsis" }, ps.map((p) => p.role).join(", "))), /* @__PURE__ */ import_react6.default.createElement("span", { className: "hx-side-meta" }, ps.length))));
}

// app/proto/YouPage.jsx
var import_react8 = __toESM(require("react"), 1);
var import_framer_motion6 = require("framer-motion");

// app/proto/HaxMark.jsx
var import_react7 = __toESM(require("react"), 1);
var import_framer_motion5 = require("framer-motion");
var SCAN = { duration: 1.6, ease: [0.45, 0, 0.55, 1] };
function HaxMark({ size = 28, state: state2 = "idle" }) {
  const still = (0, import_framer_motion5.useReducedMotion)();
  const eye = {
    idle: { cx: 59, cy: 107 },
    working: still ? { cx: 109, cy: 107 } : { cx: [59, 159, 59], cy: 107 },
    done: still ? { cx: 59, cy: 107 } : { cx: 59, cy: [107, 92, 107] },
    needs: { cx: 59, cy: 107 }
  }[state2];
  const eyeT = state2 === "working" && !still ? { ...SCAN, repeat: Infinity } : { duration: 0.35, ease: [0.2, 0.7, 0.2, 1] };
  return /* @__PURE__ */ import_react7.default.createElement("svg", { width: size, height: size, viewBox: "0 0 242 242", "aria-hidden": true, className: `hax-mark is-${state2}` }, /* @__PURE__ */ import_react7.default.createElement("g", { transform: "translate(10,10)" }, /* @__PURE__ */ import_react7.default.createElement("rect", { x: "12", y: "12", width: "210", height: "210", rx: "34", fill: "var(--accent)" }), /* @__PURE__ */ import_react7.default.createElement("rect", { x: "3", y: "3", width: "204", height: "204", rx: "31", fill: "var(--mark)", stroke: "var(--mark-edge)", strokeWidth: "6" }), /* @__PURE__ */ import_react7.default.createElement("rect", { x: "42", y: "90", width: "134", height: "34", rx: "17", fill: "var(--accent)" }), state2 === "needs" && !still && /* @__PURE__ */ import_react7.default.createElement(import_framer_motion5.motion.circle, { cx: "59", cy: "107", r: "14", fill: "var(--accent)", initial: { r: 14, opacity: 0.6 }, animate: { r: [14, 30], opacity: [0.6, 0] }, transition: { duration: 1.6, repeat: Infinity, ease: "easeOut" } }), /* @__PURE__ */ import_react7.default.createElement(import_framer_motion5.motion.circle, { r: "14", fill: "#fff", initial: { cx: 59, cy: 107 }, animate: eye, transition: eyeT }), [71, 111, 151].map((cx, i) => /* @__PURE__ */ import_react7.default.createElement(
    import_framer_motion5.motion.circle,
    {
      key: cx,
      cx,
      cy: "159",
      r: "9",
      fill: "var(--mark-dots)",
      animate: state2 === "working" && !still ? { opacity: [0.35, 1, 0.35] } : state2 === "done" ? { fill: "var(--accent)" } : { opacity: 1 },
      transition: state2 === "working" ? { duration: 1.2, repeat: Infinity, delay: i * 0.2 } : { duration: 0.3, delay: i * 0.08 }
    }
  ))));
}

// app/live.js
var json2 = async (r) => {
  const body = await r.json().catch(() => null);
  if (!r.ok || body?.ok === false) throw new Error(body?.error || `the app could not read (${r.status})`);
  return body?.data ?? body;
};
async function read2(q, params = "") {
  if (typeof globalThis.fetch !== "function") throw new Error("the page cannot read");
  return json2(await globalThis.fetch(`/haxjobs/read?q=${encodeURIComponent(q)}${params}`, { headers: { accept: "application/json" } }));
}
async function op(body) {
  const r = await globalThis.fetch("/haxjobs/op", { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(body) });
  return json2(r);
}
async function answer(body) {
  const r = await globalThis.fetch("/haxjobs/answer", { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(body) });
  return json2(r);
}
async function answerQuestion({ sessionId, callId, text, selected }) {
  return answer({
    sessionId,
    callId,
    ...typeof text === "string" && text.trim() ? { text } : {},
    ...Array.isArray(selected) && selected.length ? { selected } : {}
  });
}
async function sendReply(text, sessionId) {
  return answer({ ...typeof sessionId === "string" && sessionId.trim() ? { sessionId } : {}, text });
}
async function loadApp() {
  const brief = await read2("brief");
  const onboarding = await read2("onboarding").catch(() => null);
  const [today2, roles2, profiles, people2, next, profile, saves, holds, bank2, accounts2, needs2, mail2, foryou2, jobs2] = await Promise.all([
    read2("today").catch(() => null),
    read2("roles").catch(() => null),
    read2("profiles").catch(() => null),
    read2("people").catch(() => null),
    read2("next").catch(() => null),
    read2("profile").catch(() => null),
    read2("saves").catch(() => null),
    read2("holds").catch(() => null),
    read2("bank").catch(() => null),
    read2("accounts").catch(() => null),
    read2("needs").catch(() => null),
    read2("mail").catch(() => null),
    read2("foryou").catch(() => null),
    read2("jobs").catch(() => null)
  ]);
  return { brief, onboarding, today: today2, roles: roles2, profiles, people: people2, next, profile, saves, holds, bank: bank2, accounts: accounts2, needs: needs2, mail: mail2, foryou: foryou2, jobs: jobs2 };
}
async function loadOnboarding() {
  return read2("onboarding");
}
async function loadMail() {
  return read2("mail");
}
async function loadForyou() {
  return read2("foryou");
}
async function loadRole(appId) {
  return read2("role", `&app=${encodeURIComponent(appId)}`);
}
async function loadJobs(tab) {
  const suffix = typeof tab === "string" && tab ? `&tab=${encodeURIComponent(tab)}` : "";
  return read2("jobs", suffix);
}
async function loadMorning(id) {
  return read2("morning", `&id=${encodeURIComponent(id)}`);
}
async function noteHome(sessionId) {
  if (typeof sessionId !== "string" || !sessionId.trim()) return null;
  const r = await globalThis.fetch("/haxjobs/home", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sessionId: sessionId.trim() })
  });
  return json2(r);
}

// app/proto/YouPage.jsx
var G = Object.fromEntries(groups.map((g) => [g.id, (g.facts ?? []).filter((f) => f.usage !== "history_only")]));
var factsOf = (id) => G[id] ?? [];
var val = (path) => groups.flatMap((g) => g.facts).find((f) => f.path === path);
var ym = (s) => s ? (/* @__PURE__ */ new Date(`${s}-01`)).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "";
var NAV = [
  { group: "You", items: [["overview", "Overview", "home"], ["work", "Work", "briefcase"], ["projects", "Projects", "cube"], ["skills", "Skills", "spark"], ["education", "Education", "cap"]] },
  { group: "Applying", items: [["lines", "Lines of work", "layers"], ["rtw", "Right to work", "shield"], ["when", "When you can work", "clock"], ["where", "Where you will work", "pin"], ["pay", "Pay", "pound"], ["answers", "Answers Hax gives", "chat"]] },
  { group: "Hax", items: [["may", "What Hax may do", "bot"], ["accounts", "Accounts Hax made", "key"], ["notify", "Notifications", "bell"]] }
];
var FOOT = [["appearance", "Appearance", "palette"]];
var TITLE = Object.fromEntries([...NAV.flatMap((g) => g.items), ...FOOT].map(([id, t]) => [id, t]));
var ease = [0.2, 0.7, 0.2, 1];
function YouPage(look2) {
  const { theme, setTheme } = look2;
  const { section = "overview" } = useParams();
  const nav = useNavigate();
  const [q, setQ] = (0, import_react8.useState)("");
  const match = (t) => !q || t.toLowerCase().includes(q.toLowerCase());
  return /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-frame" }, /* @__PURE__ */ import_react8.default.createElement("nav", { className: "st-nav" }, /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-search" }, /* @__PURE__ */ import_react8.default.createElement(Icon, { name: "search", size: 16 }), /* @__PURE__ */ import_react8.default.createElement("input", { placeholder: "Search", value: q, onChange: (e) => setQ(e.target.value) })), NAV.map((g) => {
    const items = g.items.filter(([, t]) => match(t));
    if (!items.length) return null;
    return /* @__PURE__ */ import_react8.default.createElement("div", { key: g.group, className: "st-group" }, items.map(([id, t, ic]) => /* @__PURE__ */ import_react8.default.createElement(NavItem, { key: id, id, t, ic, on: section === id })));
  }), /* @__PURE__ */ import_react8.default.createElement("span", { className: "grow" }), FOOT.map(([id, t, ic]) => /* @__PURE__ */ import_react8.default.createElement(NavItem, { key: id, id, t, ic, on: section === id }))), /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-body" }, /* @__PURE__ */ import_react8.default.createElement("header", { className: "st-head" }, /* @__PURE__ */ import_react8.default.createElement("span", null, TITLE[section] ?? "You"), /* @__PURE__ */ import_react8.default.createElement("button", { className: "hx-icon-btn", "aria-label": "Close", onClick: () => look2.onClose ? look2.onClose() : nav("/") }, "\u2715")), /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.AnimatePresence, { mode: "wait" }, /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.motion.section, { key: section, className: "st-content", initial: { opacity: 0, x: 10 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -10 }, transition: { duration: 0.18, ease } }, SECTIONS[section]?.(look2) ?? /* @__PURE__ */ import_react8.default.createElement("p", { className: "muted" }, "Nothing here yet.")))));
}
function NavItem({ id, t, ic, on }) {
  return /* @__PURE__ */ import_react8.default.createElement(NavLink, { to: `/you/${id}`, className: `st-item ${on ? "on" : ""}` }, on && /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.motion.span, { layoutId: "st-pill", className: "st-pill", transition: { type: "spring", stiffness: 500, damping: 40 } }), /* @__PURE__ */ import_react8.default.createElement("span", { className: "st-item-in" }, /* @__PURE__ */ import_react8.default.createElement(Icon, { name: ic, size: 17 }), t));
}
function Stagger({ children }) {
  return import_react8.default.Children.toArray(children).map((c, i) => /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.motion.div, { key: i, initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, transition: { delay: Math.min(i, 12) * 0.03, duration: 0.2, ease } }, c));
}
function H({ children }) {
  return /* @__PURE__ */ import_react8.default.createElement("h2", { className: "st-h" }, children);
}
function Row({ title, note, children, ask = true }) {
  const [asked, setAsked] = (0, import_react8.useState)(false);
  return /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-row" }, /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-row-text" }, /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-row-title" }, title), note && /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-row-note" }, note), /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.AnimatePresence, null, asked && /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.motion.div, { initial: { opacity: 0, height: 0 }, animate: { opacity: 1, height: "auto" }, exit: { opacity: 0, height: 0 }, className: "st-asked" }, 'Hax will look at "', title, '" and bring you a change to agree.'))), /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-row-ctl" }, ask && /* @__PURE__ */ import_react8.default.createElement("button", { className: "st-ask", onClick: () => setAsked(!asked) }, "Ask Hax"), children));
}
function Editable({ value }) {
  const [edit, setEdit] = (0, import_react8.useState)(false);
  const [v, setV] = (0, import_react8.useState)(value);
  const [saved, setSaved] = (0, import_react8.useState)(false);
  if (edit) {
    return /* @__PURE__ */ import_react8.default.createElement("form", { className: "st-edit", onSubmit: (e) => {
      e.preventDefault();
      setV(e.target.v.value);
      setEdit(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } }, /* @__PURE__ */ import_react8.default.createElement("input", { name: "v", defaultValue: v, autoFocus: true }), /* @__PURE__ */ import_react8.default.createElement("button", { type: "button", className: "st-btn quiet", onClick: () => setEdit(false) }, "Cancel"), /* @__PURE__ */ import_react8.default.createElement("button", { className: "st-btn primary" }, "Save"));
  }
  return /* @__PURE__ */ import_react8.default.createElement(import_react8.default.Fragment, null, /* @__PURE__ */ import_react8.default.createElement("span", { className: "st-value" }, v), /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.AnimatePresence, null, saved && /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.motion.span, { initial: { opacity: 0, scale: 0.6 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0 }, className: "st-tick" }, /* @__PURE__ */ import_react8.default.createElement(Icon, { name: "check", size: 15 }))), /* @__PURE__ */ import_react8.default.createElement("button", { className: "st-btn", onClick: () => setEdit(true) }, "Edit"));
}
function Toggle({ on, set: set2 }) {
  return /* @__PURE__ */ import_react8.default.createElement("button", { className: `st-toggle ${on ? "on" : ""}`, onClick: set2, role: "switch", "aria-checked": on }, /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.motion.span, { layout: true, transition: { type: "spring", stiffness: 600, damping: 34 } }));
}
function Seg({ options, value, set: set2, id }) {
  return /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-seg" }, options.map((o) => /* @__PURE__ */ import_react8.default.createElement("button", { key: o, className: value === o ? "on" : "", onClick: () => set2(o) }, value === o && /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.motion.span, { layoutId: `seg-${id}`, className: "st-seg-pill", transition: { type: "spring", stiffness: 500, damping: 38 } }), /* @__PURE__ */ import_react8.default.createElement("span", { style: { position: "relative" } }, o))));
}
function Opening({ title, note, meta, children }) {
  const [open, setOpen] = (0, import_react8.useState)(false);
  return /* @__PURE__ */ import_react8.default.createElement("div", { className: `st-open ${open ? "is-open" : ""}` }, /* @__PURE__ */ import_react8.default.createElement("button", { className: "st-open-head", onClick: () => setOpen(!open), "aria-expanded": open }, /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-row-text" }, /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-row-title" }, title), note && /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-row-note" }, note)), meta && /* @__PURE__ */ import_react8.default.createElement("span", { className: "st-meta" }, meta), /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.motion.span, { animate: { rotate: open ? 90 : 0 }, transition: { duration: 0.18 }, className: "hx-chev" }, /* @__PURE__ */ import_react8.default.createElement(Icon, { name: "chev", size: 16 }))), /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.AnimatePresence, { initial: false }, open && /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.motion.div, { initial: { height: 0, opacity: 0 }, animate: { height: "auto", opacity: 1 }, exit: { height: 0, opacity: 0 }, transition: { duration: 0.22, ease }, style: { overflow: "hidden" } }, /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-open-body" }, children))));
}
function Overview() {
  const needs2 = (gaps ?? []).slice(0, 3).map((g) => [g.id, `What can you tell Hax about: ${g.what}?`, (g.themes ?? []).join(", ")]);
  return /* @__PURE__ */ import_react8.default.createElement(import_react8.default.Fragment, null, /* @__PURE__ */ import_react8.default.createElement("p", { className: "st-read" }, readText()), /* @__PURE__ */ import_react8.default.createElement(H, null, "Hax still needs"), /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-cards" }, /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.AnimatePresence, { initial: false }, needs2.map(([id, qn, why]) => /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.motion.div, { key: id, layout: true, initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, scale: 0.96 }, transition: { duration: 0.2 }, className: "st-card" }, /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-row-title" }, qn), /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-row-note" }, why), /* @__PURE__ */ import_react8.default.createElement("div", { className: "row", style: { gap: 6, marginTop: 10 } }, /* @__PURE__ */ import_react8.default.createElement("button", { className: "st-btn", onClick: () => location.assign("/you") }, "Tell Hax"))))), !needs2.length && /* @__PURE__ */ import_react8.default.createElement("p", { className: "muted" }, "Nothing for now. Thank you.")), /* @__PURE__ */ import_react8.default.createElement(H, null, "Your lines of work"), /* @__PURE__ */ import_react8.default.createElement(Stagger, null, lines.filter((l) => l.roles.length).map((l) => /* @__PURE__ */ import_react8.default.createElement(Row, { key: l.id, title: l.name, note: `${l.roles.length} open roles Hax thinks you fit`, ask: false }, /* @__PURE__ */ import_react8.default.createElement(NavLink, { className: "st-btn", to: `/roles/${l.id}` }, "See roles")))));
}
function Work() {
  const jobs2 = factsOf("work").filter((f) => f.value?.title);
  return /* @__PURE__ */ import_react8.default.createElement(import_react8.default.Fragment, null, /* @__PURE__ */ import_react8.default.createElement(H, null, "Jobs"), /* @__PURE__ */ import_react8.default.createElement(Stagger, null, jobs2.map((f) => /* @__PURE__ */ import_react8.default.createElement(Opening, { key: f.path, title: f.value?.title ?? f.label, note: f.value?.employer ?? f.display, meta: f.value?.end ? ym(f.value.end) : "Now" }, /* @__PURE__ */ import_react8.default.createElement("p", { className: "st-para" }, f.value?.summary ?? f.meaning), f.value?.start && /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-mini" }, /* @__PURE__ */ import_react8.default.createElement("span", null, "From"), /* @__PURE__ */ import_react8.default.createElement("span", null, ym(f.value.start))), f.value?.location && /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-mini" }, /* @__PURE__ */ import_react8.default.createElement("span", null, "Where"), /* @__PURE__ */ import_react8.default.createElement("span", null, f.value.location)), /* @__PURE__ */ import_react8.default.createElement("div", { className: "row", style: { gap: 6, marginTop: 10 } }, /* @__PURE__ */ import_react8.default.createElement("button", { className: "st-btn" }, "Edit"), /* @__PURE__ */ import_react8.default.createElement("button", { className: "st-btn" }, "Ask Hax"))))));
}
function Projects() {
  return /* @__PURE__ */ import_react8.default.createElement(import_react8.default.Fragment, null, /* @__PURE__ */ import_react8.default.createElement(H, null, "What you have built"), /* @__PURE__ */ import_react8.default.createElement(Stagger, null, factsOf("built").map((f) => /* @__PURE__ */ import_react8.default.createElement(Opening, { key: f.path, title: f.value?.name ?? f.label, note: f.value?.purpose?.split(/[;.]/)[0] ?? f.display }, /* @__PURE__ */ import_react8.default.createElement("p", { className: "st-para" }, f.value?.purpose ?? f.meaning), f.value?.links?.repository && /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-mini" }, /* @__PURE__ */ import_react8.default.createElement("span", null, "Code"), /* @__PURE__ */ import_react8.default.createElement("span", null, f.value.links.repository.replace("https://", ""))), /* @__PURE__ */ import_react8.default.createElement("div", { className: "row", style: { gap: 6, marginTop: 10 } }, /* @__PURE__ */ import_react8.default.createElement("button", { className: "st-btn" }, "Edit"), /* @__PURE__ */ import_react8.default.createElement("button", { className: "st-btn" }, "Ask Hax"))))));
}
function Skills() {
  const kinds = (0, import_react8.useMemo)(() => factsOf("skills").reduce((m, f) => ((m[f.value?.kind ?? "other"] ??= []).push(f.value?.name ?? f.display ?? f.label), m), {}), []);
  const NAME = { language: "Languages", framework: "Frameworks", library: "Libraries", tool: "Tools", practice: "Ways of working", platform: "Platforms", other: "Other" };
  return /* @__PURE__ */ import_react8.default.createElement(import_react8.default.Fragment, null, Object.entries(kinds).map(([k, names]) => /* @__PURE__ */ import_react8.default.createElement("div", { key: k }, /* @__PURE__ */ import_react8.default.createElement(H, null, NAME[k] ?? k[0].toUpperCase() + k.slice(1)), /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-chips" }, names.map((n, i) => /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.motion.span, { key: n, initial: { opacity: 0, scale: 0.9 }, animate: { opacity: 1, scale: 1 }, transition: { delay: Math.min(i, 20) * 0.015 }, className: "st-chip" }, n)), /* @__PURE__ */ import_react8.default.createElement("button", { className: "st-chip add" }, "+ Add")))));
}
function Education() {
  return /* @__PURE__ */ import_react8.default.createElement(import_react8.default.Fragment, null, /* @__PURE__ */ import_react8.default.createElement(H, null, "Qualifications"), /* @__PURE__ */ import_react8.default.createElement(Stagger, null, factsOf("education").map((f) => /* @__PURE__ */ import_react8.default.createElement(Row, { key: f.path, title: String(f.display ?? f.label).split(" \xB7 ")[0], note: f.label }, /* @__PURE__ */ import_react8.default.createElement("button", { className: "st-btn" }, "Edit")))));
}
function Lines() {
  const [on, setOn] = (0, import_react8.useState)(Object.fromEntries(lines.map((l) => [l.id, l.roles.length > 0])));
  const [how, setHow] = (0, import_react8.useState)(Object.fromEntries(lines.map((l) => [l.id, "Most fits"])));
  return /* @__PURE__ */ import_react8.default.createElement(import_react8.default.Fragment, null, /* @__PURE__ */ import_react8.default.createElement("p", { className: "st-intro" }, "The kinds of work Hax looks for you. Switch one off and Hax stops applying to it."), /* @__PURE__ */ import_react8.default.createElement(Stagger, null, lines.map((l) => /* @__PURE__ */ import_react8.default.createElement(Row, { key: l.id, title: l.name, note: on[l.id] ? `${l.roles.length} open roles` : "Hax is not looking", ask: false }, /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.AnimatePresence, null, on[l.id] && /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.motion.div, { initial: { opacity: 0, x: 8 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: 8 } }, /* @__PURE__ */ import_react8.default.createElement(Seg, { id: l.id, options: ["Best only", "Most fits", "Everything"], value: how[l.id], set: (v) => setHow({ ...how, [l.id]: v }) }))), /* @__PURE__ */ import_react8.default.createElement(Toggle, { on: on[l.id], set: () => setOn({ ...on, [l.id]: !on[l.id] }) })))));
}
function Rtw() {
  return /* @__PURE__ */ import_react8.default.createElement(Stagger, null, /* @__PURE__ */ import_react8.default.createElement(Row, { title: "What Hax says", note: "Used only when a form or a person asks." }, /* @__PURE__ */ import_react8.default.createElement(Editable, { value: val("person/right-to-work.public_wording")?.display ?? "full right to work in the UK" })), /* @__PURE__ */ import_react8.default.createElement(Row, { title: "Sponsorship", note: "Your answer to \u201Cwill you need sponsorship now or in the future?\u201D" }, /* @__PURE__ */ import_react8.default.createElement(Seg, { id: "spons", options: ["Yes", "No"], value: "Yes", set: () => {
  } })), /* @__PURE__ */ import_react8.default.createElement(Row, { title: "Dates and route", note: "Go into form fields that ask for them, never into what you write.", ask: false }, /* @__PURE__ */ import_react8.default.createElement("span", { className: "st-value muted" }, "Kept private")));
}
function When() {
  const [shift, setShift] = (0, import_react8.useState)("Overnight");
  return /* @__PURE__ */ import_react8.default.createElement(Stagger, null, /* @__PURE__ */ import_react8.default.createElement(Row, { title: "Start", note: "What Hax tells employers." }, /* @__PURE__ */ import_react8.default.createElement(Editable, { value: val("person/availability.earliest_start")?.display ?? "Immediately" })), /* @__PURE__ */ import_react8.default.createElement(Row, { title: "Shifts you want", note: "For hands-on work, Hax looks for these first." }, /* @__PURE__ */ import_react8.default.createElement(Seg, { id: "shift", options: ["Overnight", "Early", "Day", "Evening", "Any"], value: shift, set: setShift })), /* @__PURE__ */ import_react8.default.createElement(Row, { title: "Fewest hours a week", note: "Hax skips roles with fewer." }, /* @__PURE__ */ import_react8.default.createElement(Editable, { value: "20" })), /* @__PURE__ */ import_react8.default.createElement(Row, { title: "Now working", note: "Said on forms that ask for your current job." }, /* @__PURE__ */ import_react8.default.createElement(Editable, { value: val("person/availability.employment_status")?.display ?? "" })));
}
function Where() {
  const places = val("preference/location.places")?.value ?? [];
  return /* @__PURE__ */ import_react8.default.createElement(import_react8.default.Fragment, null, /* @__PURE__ */ import_react8.default.createElement(Stagger, null, /* @__PURE__ */ import_react8.default.createElement(Row, { title: "Home", note: "City only, never your address." }, /* @__PURE__ */ import_react8.default.createElement(Editable, { value: val("preference/location.home")?.display ?? "London" })), /* @__PURE__ */ import_react8.default.createElement(Row, { title: "Commuting", note: "Hax answers Yes to commute questions unless it is impossible.", ask: false }, /* @__PURE__ */ import_react8.default.createElement(Toggle, { on: true, set: () => {
  } }))), /* @__PURE__ */ import_react8.default.createElement(H, null, "Places Hax looks"), /* @__PURE__ */ import_react8.default.createElement("div", { className: "st-chips" }, places.map((p) => /* @__PURE__ */ import_react8.default.createElement("span", { key: p, className: "st-chip" }, p)), /* @__PURE__ */ import_react8.default.createElement("button", { className: "st-chip add" }, "+ Add")));
}
function Pay() {
  return /* @__PURE__ */ import_react8.default.createElement(Stagger, null, /* @__PURE__ */ import_react8.default.createElement(Row, { title: "Salary questions", note: "Hax answers \u201COpen to discussion\u201D and never names a number." }, /* @__PURE__ */ import_react8.default.createElement("span", { className: "st-value" }, "Open to discussion")), /* @__PURE__ */ import_react8.default.createElement(Row, { title: "Hands-on hourly rate", note: "Hax skips adverts below this." }, /* @__PURE__ */ import_react8.default.createElement(Editable, { value: "\xA313.50" })), /* @__PURE__ */ import_react8.default.createElement(Row, { title: "Zero hour contracts", note: "Hax never applies to them.", ask: false }, /* @__PURE__ */ import_react8.default.createElement(Toggle, { on: false, set: () => {
  } })));
}
function Answers() {
  const qs = (bank?.entries ?? []).map((e) => [e.question || e.id, (e.wordings ?? [])[0] ?? "Kept for forms"]);
  return /* @__PURE__ */ import_react8.default.createElement(import_react8.default.Fragment, null, /* @__PURE__ */ import_react8.default.createElement("p", { className: "st-intro" }, "How Hax answers questions forms ask again and again."), qs.length ? /* @__PURE__ */ import_react8.default.createElement(Stagger, null, qs.map(([qn, a]) => /* @__PURE__ */ import_react8.default.createElement(Row, { key: qn, title: qn }, /* @__PURE__ */ import_react8.default.createElement(Editable, { value: a })))) : /* @__PURE__ */ import_react8.default.createElement("p", { className: "muted" }, "Nothing in the answer bank yet. Hax adds to it as forms ask."));
}
function May() {
  const ways = permissions?.ways ?? {};
  const ACTS = [
    ["apply", "Apply to roles you have already said yes to"],
    ["smaller_boards", "Apply on the smaller boards"],
    ["message", "Send messages it wrote"],
    ["chase", "Chase employers who went quiet"],
    ["calendar", "Add interviews to your calendar"]
  ];
  return /* @__PURE__ */ import_react8.default.createElement(import_react8.default.Fragment, null, /* @__PURE__ */ import_react8.default.createElement(Stagger, null, ACTS.map(([id, t]) => /* @__PURE__ */ import_react8.default.createElement(Row, { key: id, title: t, note: ways[id] === "tell_me_after" ? "Do it, tell me after" : "Ask me first", ask: false }, /* @__PURE__ */ import_react8.default.createElement("span", { className: "st-value muted" }, ways[id] === "tell_me_after" ? "Tells me after" : "Asks first")))), /* @__PURE__ */ import_react8.default.createElement(H, null, "Always yours"), /* @__PURE__ */ import_react8.default.createElement("p", { className: "st-intro" }, "Signing anything, fees, accepting an offer, Indeed, your passwords."));
}
function Accounts() {
  return /* @__PURE__ */ import_react8.default.createElement(import_react8.default.Fragment, null, accounts.length ? /* @__PURE__ */ import_react8.default.createElement(Stagger, null, accounts.map((a) => /* @__PURE__ */ import_react8.default.createElement(Row, { key: `${a.site}-${a.host}`, title: a.site || a.host, note: a.how ?? a.method ?? "Signed in", ask: false }, /* @__PURE__ */ import_react8.default.createElement("span", { className: "st-value muted" }, a.host)))) : /* @__PURE__ */ import_react8.default.createElement("p", { className: "muted" }, "No accounts Hax has made for you."));
}
var EMAIL_NOTE = {
  connected: "Connected. Hax reads new replies and job alerts from your inbox.",
  needs_reconnect: "Your Google sign-in has expired. Sign in again so Hax can keep reading replies and alerts.",
  pending: "Email setup is not ready on this computer yet. You can connect once it is set up.",
  none: "Not connected. Connect your email so Hax can read replies and job alerts."
};
function EmailConnection({ onRefresh }) {
  const st = mailStatus(mail);
  const [busy, setBusy] = (0, import_react8.useState)(null);
  const [error, setError] = (0, import_react8.useState)(null);
  const run = async (name) => {
    if (busy) return;
    setBusy(name);
    setError(null);
    try {
      await op({ op: name });
      await onRefresh?.();
    } catch (e) {
      const said = String(e?.message ?? e ?? "");
      setError(name === "mail_connect" && /client|config|not ready|not set up|gmail-client/i.test(said) ? "Email setup is not ready on this computer yet." : "That did not finish. Try again when you can.");
    } finally {
      setBusy(null);
    }
  };
  const note = st === "connected" && mailIsGmail(mail) ? "Connected. Hax reads new replies and job alerts from your Gmail." : EMAIL_NOTE[st];
  return /* @__PURE__ */ import_react8.default.createElement(import_react8.default.Fragment, null, /* @__PURE__ */ import_react8.default.createElement(H, null, "Email"), /* @__PURE__ */ import_react8.default.createElement(Stagger, null, /* @__PURE__ */ import_react8.default.createElement(Row, { title: "Your email", note, ask: false }, st === "connected" && mailIsGmail(mail) ? /* @__PURE__ */ import_react8.default.createElement("button", { className: "st-btn", disabled: !!busy, onClick: () => run("mail_disconnect") }, busy === "mail_disconnect" ? "Disconnecting\u2026" : "Disconnect") : null, st === "needs_reconnect" ? /* @__PURE__ */ import_react8.default.createElement("button", { className: "st-btn primary", disabled: !!busy, onClick: () => run("mail_connect") }, busy === "mail_connect" ? "Waiting for Google\u2026" : "Reconnect") : null, st === "none" ? /* @__PURE__ */ import_react8.default.createElement("button", { className: "st-btn primary", disabled: !!busy, onClick: () => run("mail_connect") }, busy === "mail_connect" ? "Waiting for Google\u2026" : "Connect email") : null, st === "pending" ? /* @__PURE__ */ import_react8.default.createElement("span", { className: "st-value muted" }, "Not ready yet") : null)), error ? /* @__PURE__ */ import_react8.default.createElement("p", { className: "st-intro", role: "alert" }, error) : null);
}
function Notify({ onRefresh }) {
  const [n, setN] = (0, import_react8.useState)({ needs: true, reply: true, interview: true, daily: false });
  return /* @__PURE__ */ import_react8.default.createElement(import_react8.default.Fragment, null, /* @__PURE__ */ import_react8.default.createElement(EmailConnection, { onRefresh }), /* @__PURE__ */ import_react8.default.createElement(H, null, "Reminders"), /* @__PURE__ */ import_react8.default.createElement(Stagger, null, [["needs", "Something needs you", "A role is ready to send, or Hax has a question."], ["reply", "An employer replied", "Any reply, good or bad."], ["interview", "Interviews", "Booked, moved, or tomorrow."], ["daily", "A morning summary", "One message with the day ahead."]].map(([k, t, d]) => /* @__PURE__ */ import_react8.default.createElement(Row, { key: k, title: t, note: d, ask: false }, /* @__PURE__ */ import_react8.default.createElement(Toggle, { on: n[k], set: () => setN({ ...n, [k]: !n[k] }) })))));
}
var SKINS = [
  ["hax", "Hax", "The default", ["#111111", "#EDEBE5", "#1C9CE5"]],
  ["paper", "Paper", "Warm and editorial", ["#1F1B16", "#F4EFE6", "#C2603A"]],
  ["slate", "Slate", "Cool and precise", ["#14161C", "#F3F4F7", "#5B5BD6"]],
  ["moss", "Moss", "Soft and quiet", ["#171A16", "#F2F3EF", "#4F8A5B"]],
  ["contrast", "Contrast", "Easiest to read", ["#000000", "#FFFFFF", "#0057D9"]]
];
function Appearance({ theme, setTheme, skin, setSkin, motionPref, setMotionPref }) {
  const [demo, setDemo] = (0, import_react8.useState)("working");
  return /* @__PURE__ */ import_react8.default.createElement(import_react8.default.Fragment, null, /* @__PURE__ */ import_react8.default.createElement(H, null, "Theme"), /* @__PURE__ */ import_react8.default.createElement("div", { className: "sk-grid" }, SKINS.map(([id, name, note, [ink, bg, acc]]) => /* @__PURE__ */ import_react8.default.createElement(import_framer_motion6.motion.button, { key: id, whileHover: { y: -2 }, whileTap: { scale: 0.98 }, className: `sk-card ${skin === id ? "on" : ""}`, onClick: () => setSkin(id) }, /* @__PURE__ */ import_react8.default.createElement("div", { className: "sk-prev", "data-skin": id, style: { background: theme === "dark" ? ink : bg } }, /* @__PURE__ */ import_react8.default.createElement("span", { style: { "--accent": acc, "--mark": "#1b1b1b", "--mark-edge": "#000", "--mark-dots": "#3a3a3a" } }, /* @__PURE__ */ import_react8.default.createElement(HaxMark, { size: 34, state: skin === id ? "working" : "idle" })), /* @__PURE__ */ import_react8.default.createElement("span", { className: "lines" }, /* @__PURE__ */ import_react8.default.createElement("i", { style: { width: "80%", background: theme === "dark" ? bg : ink, opacity: 0.85 } }), /* @__PURE__ */ import_react8.default.createElement("i", { style: { width: "55%", background: theme === "dark" ? bg : ink, opacity: 0.35 } }), /* @__PURE__ */ import_react8.default.createElement("i", { style: { width: "35%", background: acc } }))), /* @__PURE__ */ import_react8.default.createElement("div", { className: "sk-name" }, /* @__PURE__ */ import_react8.default.createElement("span", null, name), /* @__PURE__ */ import_react8.default.createElement("small", null, note))))), /* @__PURE__ */ import_react8.default.createElement(Row, { title: "Light or dark", note: "Each theme has both.", ask: false }, /* @__PURE__ */ import_react8.default.createElement(Seg, { id: "theme", options: ["Light", "Dark"], value: theme === "dark" ? "Dark" : "Light", set: (v) => setTheme(v.toLowerCase()) })), /* @__PURE__ */ import_react8.default.createElement(Row, { title: "Motion", note: "Off also follows your computer's reduce motion setting.", ask: false }, /* @__PURE__ */ import_react8.default.createElement(Seg, { id: "motion", options: ["Full", "Off"], value: motionPref, set: setMotionPref })), /* @__PURE__ */ import_react8.default.createElement(H, null, "Hax"), /* @__PURE__ */ import_react8.default.createElement("p", { className: "st-intro" }, "Hax's eye shows what it is doing. It rests when Hax is idle, reads along the visor while it works, hops when a job is done, and glows when something needs you."), /* @__PURE__ */ import_react8.default.createElement("div", { className: "sig-row" }, [["idle", "Resting"], ["working", "Working"], ["done", "Done"], ["needs", "Needs you"]].map(([s, label]) => /* @__PURE__ */ import_react8.default.createElement("figure", { key: s }, /* @__PURE__ */ import_react8.default.createElement("button", { className: "sk-card", style: { padding: 10 }, onClick: () => setDemo(s) }, /* @__PURE__ */ import_react8.default.createElement(HaxMark, { key: s + demo, size: 52, state: s })), /* @__PURE__ */ import_react8.default.createElement("figcaption", null, label)))));
}
var SECTIONS = {
  overview: () => /* @__PURE__ */ import_react8.default.createElement(Overview, null),
  work: () => /* @__PURE__ */ import_react8.default.createElement(Work, null),
  projects: () => /* @__PURE__ */ import_react8.default.createElement(Projects, null),
  skills: () => /* @__PURE__ */ import_react8.default.createElement(Skills, null),
  education: () => /* @__PURE__ */ import_react8.default.createElement(Education, null),
  lines: () => /* @__PURE__ */ import_react8.default.createElement(Lines, null),
  rtw: () => /* @__PURE__ */ import_react8.default.createElement(Rtw, null),
  when: () => /* @__PURE__ */ import_react8.default.createElement(When, null),
  where: () => /* @__PURE__ */ import_react8.default.createElement(Where, null),
  pay: () => /* @__PURE__ */ import_react8.default.createElement(Pay, null),
  answers: () => /* @__PURE__ */ import_react8.default.createElement(Answers, null),
  may: () => /* @__PURE__ */ import_react8.default.createElement(May, null),
  accounts: () => /* @__PURE__ */ import_react8.default.createElement(Accounts, null),
  notify: (p) => /* @__PURE__ */ import_react8.default.createElement(Notify, { onRefresh: p?.onRefresh }),
  appearance: (p) => /* @__PURE__ */ import_react8.default.createElement(Appearance, { ...p })
};

// app/proto/Shell.jsx
var import_react10 = __toESM(require("react"), 1);

// app/proto/thread-context.js
var import_react9 = require("react");
var ThreadRender = (0, import_react9.createContext)(null);

// app/proto/Shell.jsx
function PersonPage() {
  const { id } = useParams();
  const t = personThread(id);
  if (!t) return /* @__PURE__ */ import_react10.default.createElement("div", { className: "hx-col" }, /* @__PURE__ */ import_react10.default.createElement("p", { className: "hx-say" }, "No one here yet."));
  return /* @__PURE__ */ import_react10.default.createElement(Thread, { thread: t });
}
function TodayPage() {
  const render = (0, import_react10.useContext)(ThreadRender);
  return render ? render(today) : /* @__PURE__ */ import_react10.default.createElement(Thread, { thread: today });
}
function RolePage() {
  const { id } = useParams();
  const nav = useNavigate();
  const render = (0, import_react10.useContext)(ThreadRender);
  const t = roleThread(id);
  if (!t) return /* @__PURE__ */ import_react10.default.createElement("div", { className: "hx-col" }, /* @__PURE__ */ import_react10.default.createElement("p", { className: "hx-say" }, "That role isn't here any more."), /* @__PURE__ */ import_react10.default.createElement("button", { className: "link", onClick: () => nav("/") }, "Back to today"));
  return render ? render(t) : /* @__PURE__ */ import_react10.default.createElement(Thread, { thread: t });
}

// app/Jobs.jsx
var import_react12 = __toESM(require("react"), 1);

// app/store.js
var import_react11 = require("react");

// app/foryou.js
var FOLD_STORAGE_KEY = "haxjobs.foryou.fold.v1";
var POPPED_STORAGE_KEY = "haxjobs.foryou.popped.v1";
var asList = (value) => Array.isArray(value) ? value : [];
var timeOf = (value) => {
  if (typeof value !== "string" || !value.trim()) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
};
function compareNeeds(a, b) {
  const au = a?.urgent === true ? 0 : 1;
  const bu = b?.urgent === true ? 0 : 1;
  if (au !== bu) return au - bu;
  const ad = timeOf(a?.due);
  const bd = timeOf(b?.due);
  if (ad !== null && bd !== null && ad !== bd) return ad - bd;
  if (ad !== null && bd === null) return -1;
  if (ad === null && bd !== null) return 1;
  return String(a?.id ?? "").localeCompare(String(b?.id ?? ""));
}
function compareUpdates(a, b) {
  const at = timeOf(a?.at);
  const bt = timeOf(b?.at);
  if (at !== null && bt !== null) return bt - at;
  if (at !== null) return -1;
  if (bt !== null) return 1;
  return 0;
}
function shapeForyou(read3) {
  const source = read3 && typeof read3 === "object" && !Array.isArray(read3) ? read3 : {};
  const needs2 = asList(source.needs).filter((n) => n && typeof n === "object" && typeof n.id === "string" && n.id).slice().sort(compareNeeds);
  const needsActive = needs2.filter((n) => n.put_away !== true);
  const needsPutAway = needs2.filter((n) => n.put_away === true);
  const updates = asList(source.updates).filter((u) => u && typeof u === "object" && typeof u.id === "string" && u.id).slice().sort(compareUpdates);
  const urgent = needsActive.filter((n) => n.urgent === true).length;
  const unread = updates.filter((u) => u.read !== true).length;
  const counts2 = {
    needs: needsActive.length,
    urgent,
    put_away: needsPutAway.length,
    updates: updates.length,
    updates_unread: unread
  };
  return { needsActive, needsPutAway, updates, counts: counts2, urgent, unread };
}
function parseQuestionId(id) {
  if (typeof id !== "string" || !id.startsWith("question:")) return null;
  const rest = id.slice("question:".length);
  const at = rest.indexOf(":");
  if (at <= 0 || at === rest.length - 1) return null;
  const sessionId = rest.slice(0, at);
  const callId = rest.slice(at + 1);
  return sessionId && callId ? { sessionId, callId } : null;
}
function unseenIds(shape2) {
  const ids = [];
  for (const need of asList(shape2?.needsActive)) {
    if (need?.new === true && typeof need.id === "string" && need.id) ids.push(need.id);
  }
  for (const update of asList(shape2?.updates)) {
    if (update?.read !== true && typeof update.id === "string" && update.id) ids.push(update.id);
  }
  return [...new Set(ids)];
}
function isPrefixReply(reply) {
  return typeof reply === "string" && reply.length > 0 && /[:\s]$/.test(reply);
}
function goPath(go2) {
  if (!go2 || typeof go2 !== "object") return null;
  if (typeof go2.path === "string" && go2.path) return go2.path;
  const place = typeof go2.place === "string" ? go2.place : "";
  const appId = typeof go2.app_id === "string" && go2.app_id ? go2.app_id : null;
  if (place === "job") return appId ? `/t/${encodeURIComponent(appId)}` : "/roles";
  if (place === "jobs") return typeof go2.tab === "string" && go2.tab ? `/roles/${encodeURIComponent(go2.tab)}` : "/roles";
  if (place === "paths") return typeof go2.path_id === "string" && go2.path_id ? `/line/${encodeURIComponent(go2.path_id)}` : "/paths";
  if (place === "people") return typeof go2.person_id === "string" && go2.person_id ? `/p/${encodeURIComponent(go2.person_id)}` : "/people";
  if (place === "looks") return "/looks";
  if (place === "work") return "/work";
  if (place === "you") return "/you";
  if (place === "brief") return "/brief";
  if (place === "search") return "/";
  if (appId) return `/t/${encodeURIComponent(appId)}`;
  if (place) return `/${encodeURIComponent(place)}`;
  return null;
}
function resolveStorage(storage) {
  if (storage !== void 0) return storage;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
function loadFolds(storage) {
  const fallback = { needs: true, updates: true };
  try {
    const raw = resolveStorage(storage)?.getItem?.(FOLD_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return fallback;
    return { needs: parsed.needs !== false, updates: parsed.updates !== false };
  } catch {
    return fallback;
  }
}
function saveFolds(storage, folds) {
  const next = { needs: folds?.needs !== false, updates: folds?.updates !== false };
  try {
    resolveStorage(storage)?.setItem?.(FOLD_STORAGE_KEY, JSON.stringify(next));
  } catch {
  }
  return next;
}
function loadPopped(storage) {
  try {
    const raw = resolveStorage(storage)?.getItem?.(POPPED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string" && x).slice(-200) : [];
  } catch {
    return [];
  }
}
function savePopped(storage, ids) {
  const clean4 = [...new Set(asList(ids).filter((x) => typeof x === "string" && x))].slice(-200);
  try {
    resolveStorage(storage)?.setItem?.(POPPED_STORAGE_KEY, JSON.stringify(clean4));
  } catch {
  }
  return clean4;
}
function markPopped(storage, id, ids = null) {
  if (typeof id !== "string" || !id) return Array.isArray(ids) ? ids : loadPopped(storage);
  const current = Array.isArray(ids) ? ids : loadPopped(storage);
  return savePopped(storage, [...current.filter((x) => x !== id), id]);
}
function urgentPopup(shape2, popped = [], sheetOpen = false) {
  if (sheetOpen) return null;
  const seen = popped instanceof Set ? popped : new Set(asList(popped));
  return asList(shape2?.needsActive).find((n) => n && n.urgent === true && n.new === true && typeof n.id === "string" && !seen.has(n.id)) ?? null;
}
var popupOnce = urgentPopup;

// app/places.js
var PANEL_PREFIX = "haxjobs-";
var PLACES = Object.freeze([
  { id: "search", label: "Your search", icon: "search", home: "/" },
  { id: "jobs", label: "Jobs", icon: "jobs", home: "/roles" },
  { id: "job", label: "A job", icon: "briefcase", home: "/roles" },
  { id: "paths", label: "Paths", icon: "paths", home: "/paths" },
  { id: "people", label: "People", icon: "people", home: "/people" },
  { id: "looks", label: "Where Hax looks", icon: "looks", home: "/looks" },
  { id: "work", label: "What Hax did", icon: "work", home: "/work" },
  { id: "you", label: "You", icon: "you", home: "/you" },
  { id: "brief", label: "Your brief", icon: "brief", home: "/brief" }
].map((p, i) => Object.freeze({ ...p, key: PANEL_PREFIX + p.id, order: (i + 1) * 10 })));
var placeById = (id) => PLACES.find((p) => p.id === id) ?? null;
var placeByKey = (key) => PLACES.find((p) => p.key === key) ?? null;
var COLUMN = Object.freeze([
  Object.freeze({ id: "hax", label: "Hax", icon: "convo" }),
  Object.freeze({ id: "atwork", label: "At work", icon: "work" }),
  ...["jobs", "people", "you"].map((id) => PLACES.find((p) => p.id === id))
]);
function columnSectionOf(panelKey) {
  const place = placeByKey(panelKey);
  if (!place) return null;
  if (place.id === "job" || place.id === "paths" || place.id === "looks") return "jobs";
  if (place.id === "brief") return "you";
  if (place.id === "search" || place.id === "work") return null;
  return place.id;
}
function placeSubnav(placeId) {
  if (placeId === "jobs" || placeId === "paths" || placeId === "looks") {
    const links = [
      { id: "roles", label: "Jobs", path: "/roles", active: placeId === "jobs" },
      { id: "paths", label: "Paths", path: "/paths", active: placeId === "paths" },
      { id: "looks", label: "Where Hax looks", path: "/looks", active: placeId === "looks" }
    ];
    return placeId === "jobs" ? links.slice(1) : links;
  }
  if (placeId === "you" || placeId === "brief") {
    return [
      { id: "you", label: "You", path: "/you", active: placeId === "you" },
      { id: "brief", label: "Your brief", path: "/brief", active: placeId === "brief" }
    ];
  }
  return [];
}
function ownerOf(path = "/") {
  const p = String(path || "/");
  if (p === "/" || p.startsWith("/day/")) return "search";
  if (p === "/t" || p.startsWith("/t/")) return "job";
  if (p.startsWith("/roles") || p.startsWith("/list/")) return "jobs";
  if (p.startsWith("/paths") || p.startsWith("/line/")) return "paths";
  if (p.startsWith("/people") || p.startsWith("/p/")) return "people";
  if (p.startsWith("/you")) return "you";
  if (p.startsWith("/looks")) return "looks";
  if (p.startsWith("/work")) return "work";
  if (p.startsWith("/brief")) return "brief";
  return "search";
}
function forYouCount(read3) {
  if (read3 && typeof read3 === "object" && read3.counts && typeof read3.counts === "object" && !Array.isArray(read3.needsActive) && !Array.isArray(read3.needsPutAway) && !Array.isArray(read3.updates)) {
    return {
      items: Number(read3.counts.needs) || 0,
      urgent: Number(read3.counts.urgent) || 0,
      unread: Number(read3.counts.updates_unread) || 0
    };
  }
  const shaped = read3 && typeof read3 === "object" && Array.isArray(read3.needsActive) ? read3 : shapeForyou(read3);
  return {
    items: shaped.counts?.needs ?? 0,
    urgent: shaped.counts?.urgent ?? 0,
    unread: shaped.counts?.updates_unread ?? 0
  };
}
function runningCount(list, statuses) {
  const ids = list?.ids ?? Object.keys(list?.byId ?? {});
  const get = (id) => typeof statuses?.get === "function" ? statuses.get(id) : statuses?.[id];
  let n = 0;
  for (const id of ids) {
    const s = list?.byId?.[id];
    const st = get(id);
    if ((st?.running ?? s?.running) === true) n += 1;
  }
  return n;
}

// app/store.js
var state = { data: null, error: null, foryouError: null, version: 0 };
var pending = null;
var foryouPending = null;
var listeners = /* @__PURE__ */ new Set();
var emit = () => {
  for (const l of [...listeners]) l();
};
var set = (next) => {
  state = { ...state, ...next, version: state.version + 1 };
  emit();
};
var appStore = {
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot() {
    return state;
  },
  /** Read everything again. Concurrent callers share one read. */
  reload() {
    if (pending) return pending;
    pending = loadApp().then((data) => {
      fill(data);
      set({ data, error: null });
      return data;
    }).catch((e) => {
      set({ error: String(e?.message ?? e) });
      throw e;
    }).finally(() => {
      pending = null;
    });
    return pending;
  },
  /** The first read, once. */
  ensure() {
    return state.data ? Promise.resolve(state.data) : appStore.reload();
  },
  /** One part changed (the mail read after connecting): fill it in without reading the rest again. */
  patch(part) {
    if (!state.data) return;
    const data = { ...state.data, ...part };
    fill(data);
    set({ data });
  },
  /** Read For you again alone, so a background question and an answered item show without reading everything. */
  refreshForyou() {
    if (foryouPending) return foryouPending;
    foryouPending = loadForyou().then((foryou2) => {
      if (state.data) {
        const data = { ...state.data, foryou: foryou2 };
        fill(data);
        set({ data, foryouError: null });
      } else {
        set({ foryouError: null });
      }
      return foryou2;
    }).catch((e) => {
      set({ foryouError: String(e?.message ?? e) });
      return null;
    }).finally(() => {
      foryouPending = null;
    });
    return foryouPending;
  }
};
function useApp() {
  return (0, import_react11.useSyncExternalStore)(appStore.subscribe, appStore.getSnapshot, appStore.getSnapshot);
}
var paths = /* @__PURE__ */ new Map();
var versions = /* @__PURE__ */ new Map();
var here = /* @__PURE__ */ new Map();
var pathListeners = /* @__PURE__ */ new Set();
var placePaths = {
  get(id) {
    return paths.get(id) ?? placeById(id)?.home ?? "/";
  },
  version(id) {
    return versions.get(id) ?? 0;
  },
  set(id, path) {
    paths.set(id, path);
    here.set(id, path);
    versions.set(id, (versions.get(id) ?? 0) + 1);
    for (const l of [...pathListeners]) l();
  },
  /** Where the place's own router is now (a link inside it), for its header; starts nothing again. */
  here(id) {
    return here.get(id) ?? placePaths.get(id);
  },
  moved(id, path) {
    if (here.get(id) === path) return;
    here.set(id, path);
    for (const l of [...pathListeners]) l();
  },
  subscribe(listener) {
    pathListeners.add(listener);
    return () => pathListeners.delete(listener);
  }
};
function go(path, select) {
  const id = ownerOf(path);
  placePaths.set(id, path);
  select?.(placeById(id).key);
  return id;
}
var REVEAL_WINDOW = 4e3;
var home = { chosen: null, revealAt: 0, revealFrom: null, reveals: 0 };
var homeListeners = /* @__PURE__ */ new Set();
var homeSession = {
  subscribe(l) {
    homeListeners.add(l);
    return () => homeListeners.delete(l);
  },
  get() {
    return home.reveals;
  },
  chosen() {
    return home.chosen;
  },
  choose(id) {
    home = { ...home, chosen: id };
  },
  noteReveal(now = Date.now()) {
    home = { ...home, revealAt: now, revealFrom: home.chosen, reveals: home.reveals + 1 };
    for (const l of [...homeListeners]) l();
  },
  /** The Session to follow after a reveal: the main view, when it moved off what was shown. */
  follow(main, now = Date.now()) {
    if (!home.revealAt || now - home.revealAt > REVEAL_WINDOW || !main || main === home.revealFrom) return null;
    home = { ...home, revealAt: 0 };
    return main;
  }
};

// app/jobs.js
var JOB_TAB_IDS = Object.freeze(["new", "worth", "ready", "sent", "back", "later", "aside"]);
var JOB_TAB_LABELS = Object.freeze({
  new: "New",
  worth: "Worth it",
  ready: "Getting ready",
  sent: "Sent",
  back: "Heard back",
  later: "Later",
  aside: "Put aside"
});
var JOB_TAB_ABOUT = Object.freeze({
  new: "Found by the watch since you last looked, not yet checked.",
  worth: "Checked and worth applying.",
  ready: "Being drafted and packed, or packed and waiting on you.",
  sent: "Sent and waiting. Mail from the employer is matched to each.",
  back: "Replies, tasks and interviews.",
  later: "Kept to come back to, some with a date.",
  aside: "Not for you, each with why. Bring any back."
});
var JOB_TAB_EMPTY = Object.freeze({
  new: "Nothing new from the watch right now.",
  worth: "Nothing checked and worth applying right now.",
  ready: "Nothing is being got ready right now.",
  sent: "Nothing sent yet.",
  back: "No replies or interviews yet.",
  later: "Nothing kept for later.",
  aside: "Nothing put aside."
});
var TAB_ACTIONS_NOTE = "Hax is on it. Watch it in At work.";
var TASK_NOTE = TAB_ACTIONS_NOTE;
var JOB_TRACK = Object.freeze([
  Object.freeze({ id: "found", label: "Found" }),
  Object.freeze({ id: "checked", label: "Checked" }),
  Object.freeze({ id: "drafted", label: "Drafted" }),
  Object.freeze({ id: "packed", label: "Packed" }),
  Object.freeze({ id: "sent", label: "Sent" }),
  Object.freeze({ id: "heard_back", label: "Heard back" }),
  Object.freeze({ id: "interview", label: "Interview" }),
  Object.freeze({ id: "offer", label: "Offer" })
]);
var STAGE_N = Object.freeze({
  found: 1,
  checked: 2,
  drafted: 3,
  packed: 4,
  sent: 5,
  heard_back: 6,
  interview: 7,
  offer: 8,
  started: 9
});
var CHAIN_LABELS = Object.freeze({
  posting: "A real posting",
  form: "The form",
  facts: "The facts",
  second: "Second reader",
  legitimacy: "Legitimacy",
  class: "Class of work",
  gates: "Your rules",
  evidence: "Evidence",
  score: "Score",
  against: "Reasons against",
  review: "Fresh review",
  commit: "Commit",
  fit: "Fit check"
});
var OUT_PAPERS = Object.freeze([
  Object.freeze({ name: "cv.md", title: "CV" }),
  Object.freeze({ name: "cover.md", title: "Cover note" }),
  Object.freeze({ name: "answers.md", title: "Form answers" }),
  Object.freeze({ name: "SEND.md", title: "What goes out" })
]);
var TASK_OPS = /* @__PURE__ */ new Set(["check_role", "onboard_pack", "walk_application"]);
var WORK_ACTIONS = Object.freeze({
  check: Object.freeze({ id: "check", label: "Check it", op: "check_role", kind: "task", primary: true }),
  ready: Object.freeze({ id: "ready", label: "Get it ready", op: "onboard_pack", kind: "task", primary: true }),
  notForMe: Object.freeze({ id: "not_for_me", label: "Not for me", op: "not_for_me", kind: "instant" }),
  later: Object.freeze({ id: "later", label: "Later", op: "later", kind: "instant", quiet: true }),
  bringBack: Object.freeze({ id: "bring_back", label: "Bring back", op: "bring_back", kind: "instant" }),
  open: Object.freeze({ id: "open", label: "Open", kind: "open" })
});
var RESULT_GLYPHS = Object.freeze({ pass: "\u2713", fail: "!", warn: "!", note: "i", skip: "-", todo: "\u25CB" });
var RESULT_WORDS = Object.freeze({
  pass: "Passed",
  fail: "Stopped here",
  warn: "A doubt",
  note: "Noted",
  skip: "Skipped",
  todo: "Not reached"
});
var RESULT_KEYS = Object.freeze({
  pass: "pass",
  passed: "pass",
  ok: "pass",
  done: "pass",
  fail: "fail",
  failed: "fail",
  stop: "fail",
  stopped: "fail",
  stopped_here: "fail",
  warn: "warn",
  warning: "warn",
  doubt: "warn",
  unknown: "warn",
  flag: "warn",
  note: "note",
  noted: "note",
  skip: "skip",
  skipped: "skip",
  na: "skip",
  not_applicable: "skip",
  todo: "todo",
  not_reached: "todo",
  pending: "todo",
  waiting: "todo"
});
var EMPTY_TABS = JOB_TAB_IDS.map((id) => Object.freeze({ id, label: JOB_TAB_LABELS[id], count: 0, about: JOB_TAB_ABOUT[id] }));
var asList2 = (value) => Array.isArray(value) ? value : [];
var textOf = (value) => typeof value === "string" ? value.trim() : "";
var lowerFirst = (value) => value ? value[0].toLowerCase() + value.slice(1) : value;
function shapeJobs(read3) {
  const src = read3 && typeof read3 === "object" && !Array.isArray(read3) ? read3 : {};
  const rawTabs = asList2(src.tabs);
  const tabs = JOB_TAB_IDS.map((id) => {
    const raw = rawTabs.find((t) => t && typeof t === "object" && t.id === id);
    const count = Number(raw?.count);
    return {
      id,
      label: textOf(raw?.label) || JOB_TAB_LABELS[id],
      count: Number.isFinite(count) && count >= 0 ? count : 0,
      about: textOf(raw?.about) || JOB_TAB_ABOUT[id]
    };
  });
  const rows = asList2(src.rows).filter((r) => r && typeof r === "object" && !Array.isArray(r));
  const watch = src.watch && typeof src.watch === "object" && !Array.isArray(src.watch) ? src.watch : null;
  return { at: textOf(src.at), watch, tabs, rows };
}
function activeJobTab(tab, tabs) {
  const ids = asList2(tabs).map((t) => t?.id).filter((id) => typeof id === "string" && id);
  if (typeof tab === "string" && ids.includes(tab)) return tab;
  if (ids.includes("new")) return "new";
  return ids[0] || "new";
}
function tabEmpty(tab) {
  return JOB_TAB_EMPTY[tab] || JOB_TAB_EMPTY.new;
}
function watchSummary(watch) {
  if (!watch || typeof watch !== "object" || Array.isArray(watch)) return null;
  const read3 = watch.read && typeof watch.read === "object" && !Array.isArray(watch.read) ? watch.read : {};
  const counts2 = [];
  if (Number.isFinite(Number(read3.boards))) counts2.push(`${Number(read3.boards)} boards`);
  if (Number.isFinite(Number(read3.sites))) counts2.push(`${Number(read3.sites)} employers' sites`);
  if (Number.isFinite(Number(read3.notices))) counts2.push(`${Number(read3.notices)} notices`);
  return {
    last: textOf(watch.last_run_when) ? `Last looked ${textOf(watch.last_run_when)}` : "Not looked yet",
    read: counts2.join(", "),
    found: Number.isFinite(Number(watch.found)) ? `${Number(watch.found)} new` : "",
    next: textOf(watch.next_run_when) ? `Next look ${textOf(watch.next_run_when)}` : "Next look not set"
  };
}
function foundText(found) {
  if (!found || typeof found !== "object" || Array.isArray(found)) return "";
  const when = textOf(found.when);
  const via = textOf(found.via_label) || textOf(found.via);
  if (when && via) return `${when}, ${lowerFirst(via)}`;
  return when || via;
}
function rowQuiet(row) {
  if (!row || typeof row !== "object") return "";
  return [
    textOf(row.place),
    textOf(row.pay),
    textOf(row.path_name) || textOf(row.path),
    foundText(row.found)
  ].filter(Boolean).join(" \xB7 ");
}
function flagHot(flag) {
  if (!flag || typeof flag !== "object") return false;
  const kind = String(flag.kind ?? "");
  const label = String(flag.label ?? "");
  if (/clos|deadline|due/i.test(kind) || /^(clos|due|deadline)/i.test(label)) return true;
  if (/stop|gate/i.test(kind) || /^(stopped|stops|stopped here)/i.test(label)) return true;
  return false;
}
function rowFlags(row) {
  if (!row || typeof row !== "object") return [];
  const out = [];
  for (const raw of asList2(row.flags)) {
    if (!raw) continue;
    const label = typeof raw === "string" ? raw.trim() : textOf(raw.label);
    if (!label) continue;
    const item = {
      kind: typeof raw === "string" ? "" : String(raw.kind ?? ""),
      label,
      urgent: typeof raw === "object" && raw.urgent === true
    };
    out.push({ ...item, hot: flagHot(item) });
  }
  const closes = textOf(row.closes_when);
  if (closes && !out.some((f) => /clos|deadline|due/i.test(f.kind) || /^(clos|due|deadline)/i.test(f.label))) {
    const item = { kind: "deadline", label: closes, urgent: true };
    out.push({ ...item, hot: true });
  }
  return out;
}
function rowActions(tab, row) {
  if (!row || typeof row !== "object" || !textOf(row.app_id)) return [];
  const pick = (...keys) => keys.map((k) => ({ ...WORK_ACTIONS[k] }));
  if (tab === "new") {
    if (row.stage === "checked") return pick("ready", "notForMe", "later");
    return pick("check", "notForMe");
  }
  if (tab === "worth") return pick("ready", "notForMe", "later");
  if (tab === "later" || tab === "aside") return pick("bringBack");
  if (tab === "ready" || tab === "sent" || tab === "back") return pick("open");
  return [];
}
function opIsTask(name) {
  return typeof name === "string" && TASK_OPS.has(name);
}
function stageN(role) {
  const raw = Number(role?.stage_n);
  if (Number.isFinite(raw) && raw >= 1) return Math.min(9, Math.max(1, Math.round(raw)));
  const key = textOf(role?.stage).toLowerCase();
  return STAGE_N[key] ?? 1;
}
function trackSteps(role) {
  const n = stageN(role);
  return JOB_TRACK.map((step, i) => ({
    id: step.id,
    label: step.label,
    state: i < n - 1 ? "done" : i === n - 1 ? "now" : "todo"
  }));
}
function endedLabel(ended) {
  if (!ended || typeof ended !== "object") return "";
  if (textOf(ended.label)) return textOf(ended.label);
  const words2 = { rejected: "Rejected", closed: "Closed", held: "Put aside", not_for_me: "Not for me" };
  return words2[ended.kind] || "Ended";
}
function whenText(value) {
  if (typeof value !== "string") return "";
  const raw = value.trim();
  if (!raw) return "";
  if (!/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(raw)) return raw;
  const time = Date.parse(raw);
  if (!Number.isFinite(time)) return raw;
  const date = new Date(time);
  const day = date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const clock = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
  return clock === "00:00" ? day : `${day}, ${clock}`;
}
function shapeFacts(role, row) {
  const out = [];
  for (const item of asList2(role?.facts)) {
    if (Array.isArray(item) && item.length >= 2) {
      const label = textOf(item[0]);
      const value = textOf(item[1]);
      if (label && value) out.push({ label, value });
    } else if (item && typeof item === "object") {
      const label = textOf(item.label) || textOf(item[0]);
      const value = textOf(item.value) || textOf(item[1]);
      if (label && value) out.push({ label, value });
    }
  }
  if (out.length) return out;
  if (!row || typeof row !== "object") return out;
  for (const [label, value] of [
    ["Where", textOf(row.place)],
    ["Pay", textOf(row.pay)],
    ["Closes", textOf(row.closes_when)],
    ["Found", foundText(row.found)]
  ]) {
    if (value) out.push({ label, value });
  }
  return out;
}
function paperOf(role, name) {
  const found = asList2(role?.papers).find((p) => p && p.name === name);
  return found && typeof found === "object" ? found : null;
}
function outPapers(role) {
  const out = [];
  for (const def of OUT_PAPERS) {
    const paper = paperOf(role, def.name);
    if (!paper && def.name === "SEND.md" && typeof role?.pack?.send === "string" && role.pack.send) {
      out.push({ name: def.name, file: def.name, title: def.title, text: role.pack.send, cut: false });
      continue;
    }
    if (!paper) continue;
    out.push({
      name: def.name,
      file: def.name,
      title: def.title,
      text: typeof paper.text === "string" ? paper.text : "",
      cut: paper.cut === true
    });
  }
  return out;
}
function rolePathName(role, row, lines2) {
  const direct = textOf(role?.path_name) || textOf(row?.path_name);
  if (direct) return direct;
  const pathId = textOf(role?.path) || textOf(row?.path);
  if (!pathId) return "";
  const found = asList2(lines2).find((l) => l && l.id === pathId);
  return textOf(found?.name) || pathId;
}
function stepResult(step) {
  const raw = textOf(step?.result).toLowerCase();
  const key = RESULT_KEYS[raw] || "todo";
  return { key, label: RESULT_WORDS[key], glyph: RESULT_GLYPHS[key] };
}
function stepLabel(step) {
  if (!step || typeof step !== "object") return "Step";
  return textOf(step.label) || CHAIN_LABELS[step.step] || textOf(step.step) || "Step";
}
var byText = (by) => {
  const value = textOf(by);
  if (!value) return "";
  if (value === "agent") return "Hax";
  if (value === "owner") return "You";
  return value;
};
function stepMeta(step) {
  if (!step || typeof step !== "object") return "";
  const when = whenText(textOf(step.when) || step.at);
  return [when, byText(step.by), textOf(step.model)].filter(Boolean).join(" \xB7 ");
}
function assessSteps(role) {
  if (!role || typeof role !== "object") return [];
  const raw = asList2(role.assess?.steps).filter((s) => s && typeof s === "object");
  if (raw.length) return raw;
  if (textOf(role.stage) === "found") return [];
  if (paperOf(role, "fit.md") || role.assess?.verdict) {
    return [{
      step: "fit",
      label: "Fit check",
      result: "note",
      detail: "Read with the fit skill. Hax's view is in Overview."
    }];
  }
  return [];
}
function failedGates(step) {
  if (!step || typeof step !== "object") return [];
  const out = [];
  for (const gate of asList2(step.gates)) {
    if (!gate || typeof gate !== "object") continue;
    if (stepResult(gate).key !== "fail") continue;
    const id = textOf(gate.gate) || textOf(gate.id);
    if (!id) continue;
    out.push({ id, label: textOf(gate.label) || id });
  }
  if (out.length) return out;
  if (textOf(step.step) === "legitimacy" && stepResult(step).key === "fail") {
    return [{ id: "legitimacy", label: stepLabel(step) }];
  }
  return [];
}
function contestGateOf(step) {
  return failedGates(step)[0]?.id || null;
}
function contestedWords(item) {
  const found = item && typeof item === "object" ? item.contested : null;
  if (!found) return "";
  if (typeof found === "string") return found.trim();
  if (Array.isArray(found)) {
    return found.map((x) => typeof x === "string" ? x : textOf(x?.words)).filter(Boolean).join(" ").trim();
  }
  if (typeof found === "object") return textOf(found.words) || textOf(found.text) || textOf(found.say);
  return "";
}
function recordOf(step) {
  if (!step || typeof step !== "object") return "";
  const parts = [];
  if (step.record !== void 0 && step.record !== null) {
    if (typeof step.record === "string") {
      if (step.record.trim()) parts.push(step.record.trim());
    } else {
      try {
        parts.push(JSON.stringify(step.record, null, 2));
      } catch {
        parts.push(String(step.record));
      }
    }
  }
  if (textOf(step.file)) parts.push(`File: ${textOf(step.file)}`);
  return parts.join("\n\n");
}
function whoAnswers(autonomy) {
  const raw = String(autonomy ?? "").trim();
  if (!raw) return "";
  const norm = raw.toLowerCase().replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  if (norm.includes("only you") || norm.includes("only me") || norm === "you only" || norm === "owner only") return "only you";
  if (norm.startsWith("agent") || norm === "hax" || norm === "ai") return "Hax";
  if (norm.includes("confirm") || norm.includes("decid") || norm.includes("owner") || norm.includes("you")) return "you confirm";
  if (norm.includes("only")) return "only you";
  return raw;
}
var tableRow = (line) => /^\s*\|.*\|\s*$/.test(line);
var tableSep = (line) => /^\s*\|?[\s:|-]+\|?\s*$/.test(line) && /-/.test(line);
var tableCells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
function parseSendFields(text) {
  const lines2 = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");
  for (let i = 0; i < lines2.length; i++) {
    if (!tableRow(lines2[i]) || i + 1 >= lines2.length || !tableSep(lines2[i + 1])) continue;
    const head = tableCells(lines2[i]).map((h) => h.toLowerCase());
    const fieldCol = head.findIndex((h) => /^(field|question)\b/.test(h));
    if (fieldCol === -1) continue;
    let answerCol = head.findIndex((h) => /^(answer|value|what goes in|what to put|response)\b/.test(h));
    if (answerCol === -1) answerCol = head.findIndex((h, idx) => idx !== fieldCol && !/autonomy|whose|who|bank/.test(h));
    const whoCol = head.findIndex((h) => /autonomy|whose|who answers|^who$|answered by/.test(h));
    const rows = [];
    let j = i + 2;
    while (j < lines2.length && tableRow(lines2[j])) {
      const cells = tableCells(lines2[j]);
      if (cells.every((c) => !c)) {
        j++;
        continue;
      }
      const field = cells[fieldCol] ?? "";
      const answer2 = answerCol >= 0 ? cells[answerCol] ?? "" : "";
      const autonomy = whoCol >= 0 ? cells[whoCol] ?? "" : "";
      if (field || answer2) rows.push({ field, answer: answer2, autonomy, who: whoAnswers(autonomy) });
      j++;
    }
    if (rows.length) return rows;
  }
  return [];
}
function claimCounts(role) {
  const names = new Set(OUT_PAPERS.map((p) => p.name));
  const counts2 = /* @__PURE__ */ new Map();
  for (const paper of asList2(role?.papers)) {
    if (!paper || !names.has(paper.name) || typeof paper.text !== "string") continue;
    const re = /<!--\s*claims:\s*([\s\S]*?)-->/g;
    let match;
    while (match = re.exec(paper.text)) {
      for (const path of match[1].split(/\s+/).map((s) => s.trim()).filter(Boolean)) {
        counts2.set(path, (counts2.get(path) ?? 0) + 1);
      }
    }
  }
  return [...counts2.entries()].map(([path, count]) => ({ path, count })).sort((a, b) => b.count - a.count || a.path.localeCompare(b.path));
}
function accountText(account) {
  if (!account || typeof account !== "object" || Array.isArray(account)) return "";
  const method = textOf(account.method);
  const created = whenText(account.created);
  if (account.exists === true) return ["Account exists", method, created ? `created ${created}` : ""].filter(Boolean).join(", ");
  if (account.exists === false) return method ? `No account yet (${method})` : "No account yet";
  return [method, created ? `created ${created}` : ""].filter(Boolean).join(", ");
}
function applyingCards(applying) {
  if (!applying || typeof applying !== "object" || Array.isArray(applying)) return [];
  const cards = [
    { label: "Where", value: textOf(applying.site) },
    { label: "Platform", value: textOf(applying.platform) },
    { label: "Account", value: accountText(applying.account) },
    { label: "How Hax fills it", value: textOf(applying.mode_label) || textOf(applying.mode) }
  ].filter((c) => c.value);
  return cards;
}
function applyingSteps(applying) {
  const steps = asList2(applying?.steps).filter((s) => s && typeof s === "object");
  return steps.map((step) => {
    const state2 = textOf(step.state).toLowerCase();
    const key = state2 === "done" ? "pass" : state2 === "wait" ? "wait" : state2 === "doing" ? "warn" : "todo";
    const label = state2 === "done" ? "Done" : state2 === "wait" ? "Waiting" : state2 === "doing" ? "In progress" : state2 === "todo" ? "To do" : textOf(step.state) || "To do";
    const glyph = key === "pass" ? "\u2713" : key === "wait" ? "!" : key === "warn" ? "!" : "\u25CB";
    return { state: state2 || "todo", key, label, glyph, text: textOf(step.text), when: textOf(step.when) };
  });
}
function canCheck(role) {
  return Boolean(textOf(role?.app_id)) && !role?.ended && textOf(role?.stage) === "found" && assessSteps(role).length === 0;
}
function canGetReady(role) {
  return Boolean(textOf(role?.app_id)) && !role?.ended && stageN(role) < 5;
}
function canWalk(role) {
  const n = stageN(role);
  return Boolean(textOf(role?.app_id)) && !role?.ended && (n === 3 || n === 4);
}
function canMarkSent(role) {
  return Boolean(textOf(role?.app_id)) && !role?.ended && stageN(role) === 4;
}
function assessSummary(assess, steps) {
  const list = asList2(steps).length ? asList2(steps) : asList2(assess?.steps);
  if (!list.length) return "";
  const stoppedAt = textOf(assess?.stopped_at);
  const stopped = list.find((s) => stepResult(s).key === "fail") || (stoppedAt ? list.find((s) => s?.step === stoppedAt) : null);
  if (stopped) {
    const detail = textOf(stopped.detail).replace(/[.\s]+$/, "");
    return detail ? `Checked against your record and your rules. Stopped at ${stepLabel(stopped)}: ${detail}.` : `Checked against your record and your rules. Stopped at ${stepLabel(stopped)}.`;
  }
  const passed = list.filter((s) => stepResult(s).key === "pass").length;
  const doubts = list.filter((s) => stepResult(s).key === "warn").length;
  const parts = [];
  if (passed) parts.push(`${passed} ${passed === 1 ? "step" : "steps"} passed`);
  if (doubts) parts.push(`${doubts} with a doubt`);
  const tail = parts.length ? ` ${parts.join(", ")}.` : "";
  return `Checked against your record and your rules.${tail} Each step is under How Hax checked it.`;
}
var FIELD_LABELS = Object.freeze({
  date: "Date",
  time: "Time",
  location: "Where",
  interviewer: "Interviewer",
  interviewer_role: "Interviewer",
  role: "Role",
  company: "Company",
  format: "Format",
  notes: "Notes",
  link: "Link",
  outcome: "Outcome",
  salary: "Pay",
  start: "Start",
  deadline: "Deadline",
  reason: "Why",
  subject: "Subject",
  from_domain: "From",
  note: "Note",
  duration_minutes: "Duration"
});
var HIDDEN_AFTER_KEYS = /* @__PURE__ */ new Set(["message_id", "account", "decided_by", "confidence", "source", "received_at", "kind"]);
function fieldLabel(key) {
  const raw = String(key ?? "").trim();
  if (!raw) return "";
  if (FIELD_LABELS[raw]) return FIELD_LABELS[raw];
  const words2 = raw.replace(/[_-]+/g, " ").trim();
  return words2 ? words2[0].toUpperCase() + words2.slice(1) : "";
}
function afterEvents(role) {
  const out = [];
  for (const raw of asList2(role?.after)) {
    if (!raw || typeof raw !== "object") continue;
    const fieldMap = raw.fields && typeof raw.fields === "object" && !Array.isArray(raw.fields) ? raw.fields : {};
    const fields = Object.entries(fieldMap).filter(([key]) => !HIDDEN_AFTER_KEYS.has(key)).filter(([, value]) => value !== void 0 && value !== null && String(value).trim() !== "").map(([key, value]) => ({
      label: fieldLabel(key),
      value: typeof value === "object" ? JSON.stringify(value) : String(value).trim()
    }));
    out.push({
      when: textOf(raw.when) || whenText(raw.on),
      kind: textOf(raw.kind_label) || textOf(raw.event),
      text: textOf(raw.text),
      fields
    });
  }
  return out;
}
function storyLines(role) {
  return asList2(role?.story).filter((item) => item && typeof item === "object" && textOf(item.text)).map((item) => ({ when: textOf(item.when) || whenText(item.on), text: textOf(item.text) }));
}
function personRows(ids, peopleList) {
  const known = asList2(peopleList);
  const out = [];
  for (const raw of asList2(ids)) {
    const id = textOf(raw);
    if (!id) continue;
    const found = known.find((p) => p && p.id === id);
    out.push({
      id,
      name: textOf(found?.name) || id,
      sub: [textOf(found?.role), textOf(found?.company)].filter(Boolean).join(", ")
    });
  }
  return out;
}
function safeUrl(url) {
  const value = textOf(url);
  if (!value) return "";
  if (typeof URL === "function") {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:" || parsed.protocol === "http:" ? value : "";
    } catch {
      return "";
    }
  }
  return /^https?:\/\/[^\s]+$/i.test(value) ? value : "";
}

// app/Jobs.jsx
var EMPTY_JOBS = shapeJobs(null);
function JobsPage({ select }) {
  const { tab } = useParams();
  const nav = useNavigate();
  const { data } = useApp();
  const [snap, setSnap] = (0, import_react12.useState)(() => shapeJobs(data?.jobs));
  const [rows, setRows] = (0, import_react12.useState)(null);
  const [error, setError] = (0, import_react12.useState)(null);
  const [actionError, setActionError] = (0, import_react12.useState)(null);
  const [note, setNote] = (0, import_react12.useState)(null);
  const [busy, setBusy] = (0, import_react12.useState)(null);
  const [pathFilter, setPathFilter] = (0, import_react12.useState)("all");
  const timers = (0, import_react12.useRef)([]);
  const tabs = snap.tabs?.length ? snap.tabs : EMPTY_JOBS.tabs;
  const current = activeJobTab(tab, tabs);
  const tabRef = (0, import_react12.useRef)(current);
  tabRef.current = current;
  const clearTimers = (0, import_react12.useCallback)(() => {
    for (const timer of timers.current) clearTimeout(timer);
    timers.current = [];
  }, []);
  (0, import_react12.useEffect)(() => () => clearTimers(), [clearTimers]);
  (0, import_react12.useEffect)(() => {
    if (!tab || !JOB_TAB_IDS.includes(tab)) nav(`/roles/${current}`, { replace: true });
  }, [tab, current, nav]);
  const fetchTab = (0, import_react12.useCallback)(async (which, { quiet = false } = {}) => {
    if (!quiet) {
      setError(null);
      setRows(null);
    }
    try {
      const read3 = await loadJobs(which);
      if (read3 && typeof read3 === "object" && typeof read3.error === "string" && !Array.isArray(read3.tabs)) throw new Error(read3.error);
      const next = shapeJobs(read3);
      setSnap((prev) => ({ ...prev, ...next, watch: next.watch ?? prev.watch }));
      setRows(next.rows);
      setError(null);
    } catch (e) {
      setError(String(e?.message ?? e) || "Jobs could not be read right now.");
      setRows(null);
    }
  }, []);
  (0, import_react12.useEffect)(() => {
    clearTimers();
    setPathFilter("all");
    setNote(null);
    setActionError(null);
    setBusy(null);
    fetchTab(current);
  }, [current, fetchTab, clearTimers]);
  const refreshSoon = (0, import_react12.useCallback)(() => {
    clearTimers();
    const again = () => {
      fetchTab(current, { quiet: true }).catch(() => {
      });
    };
    timers.current.push(setTimeout(again, 5e3));
    timers.current.push(setTimeout(again, 14e3));
  }, [clearTimers, fetchTab, current]);
  (0, import_react12.useEffect)(() => {
    if (!note) return void 0;
    const onFocus = () => {
      fetchTab(current, { quiet: true }).catch(() => {
      });
    };
    globalThis.addEventListener?.("focus", onFocus);
    return () => globalThis.removeEventListener?.("focus", onFocus);
  }, [note, current, fetchTab]);
  const openRow = (row) => {
    const appId = typeof row?.app_id === "string" ? row.app_id : "";
    if (!appId) return;
    go(`/t/${encodeURIComponent(appId)}`, select);
  };
  const runRowAction = async (event, row, action) => {
    event?.stopPropagation?.();
    if (action.kind === "open") {
      openRow(row);
      return;
    }
    if (busy) return;
    const appId = typeof row?.app_id === "string" ? row.app_id : "";
    if (!appId) return;
    const startedTab = current;
    setActionError(null);
    setBusy(`${appId}:${action.id}`);
    try {
      const out = await op({ op: action.op, app_id: appId });
      if (tabRef.current !== startedTab) return;
      if (action.kind === "task" || out?.sessionId) {
        setNote(TASK_NOTE);
        refreshSoon();
      } else {
        await fetchTab(current);
      }
    } catch (e) {
      if (tabRef.current !== startedTab) return;
      setActionError("That did not finish. Try again when you can.");
      console.warn("haxjobs: Jobs action failed", e);
    } finally {
      if (tabRef.current === startedTab) setBusy(null);
    }
  };
  const pathOptions = (0, import_react12.useMemo)(() => {
    const found = /* @__PURE__ */ new Map();
    for (const row of rows ?? []) {
      const id = typeof row?.path === "string" ? row.path : "";
      if (!id) continue;
      if (!found.has(id)) found.set(id, typeof row.path_name === "string" && row.path_name || id);
    }
    return [...found.entries()];
  }, [rows]);
  (0, import_react12.useEffect)(() => {
    if (pathFilter !== "all" && !pathOptions.some(([id]) => id === pathFilter)) setPathFilter("all");
  }, [pathFilter, pathOptions]);
  const shown = (rows ?? []).filter((row) => pathFilter === "all" || row?.path === pathFilter);
  const active = tabs.find((t) => t.id === current) || tabs[0];
  if (error) {
    return /* @__PURE__ */ import_react12.default.createElement("div", { className: "hx-jobs" }, /* @__PURE__ */ import_react12.default.createElement("p", { className: "hx-jobs-alert", role: "alert" }, error), /* @__PURE__ */ import_react12.default.createElement("button", { type: "button", className: "btn small", onClick: () => fetchTab(current) }, "Try again"));
  }
  return /* @__PURE__ */ import_react12.default.createElement("div", { className: "hx-jobs" }, /* @__PURE__ */ import_react12.default.createElement(WatchStrip, { watch: snap.watch, select }), /* @__PURE__ */ import_react12.default.createElement("div", { className: "hx-jobs-tabs", role: "tablist", "aria-label": "Where jobs stand" }, tabs.map((t) => /* @__PURE__ */ import_react12.default.createElement(
    "button",
    {
      key: t.id,
      type: "button",
      role: "tab",
      "aria-selected": current === t.id,
      className: `hx-jobs-tab${current === t.id ? " on" : ""}`,
      onClick: () => {
        if (current !== t.id) nav(`/roles/${t.id}`);
      }
    },
    /* @__PURE__ */ import_react12.default.createElement("span", null, t.label),
    /* @__PURE__ */ import_react12.default.createElement("span", { className: "hx-jobs-tab-count" }, t.count)
  ))), active?.about ? /* @__PURE__ */ import_react12.default.createElement("p", { className: "hx-jobs-about" }, active.about) : null, pathOptions.length > 1 ? /* @__PURE__ */ import_react12.default.createElement("div", { className: "hx-jobs-paths", role: "group", "aria-label": "Filter by path" }, /* @__PURE__ */ import_react12.default.createElement("button", { type: "button", className: `hx-jobs-pf${pathFilter === "all" ? " on" : ""}`, "aria-pressed": pathFilter === "all", onClick: () => setPathFilter("all") }, "All paths"), pathOptions.map(([id, name]) => /* @__PURE__ */ import_react12.default.createElement("button", { key: id, type: "button", className: `hx-jobs-pf${pathFilter === id ? " on" : ""}`, "aria-pressed": pathFilter === id, onClick: () => setPathFilter(id) }, name))) : null, note ? /* @__PURE__ */ import_react12.default.createElement("p", { className: "hx-jobs-tasknote", role: "status" }, note) : null, actionError ? /* @__PURE__ */ import_react12.default.createElement("p", { className: "hx-jobs-alert", role: "alert" }, actionError) : null, rows === null ? /* @__PURE__ */ import_react12.default.createElement("p", { className: "hx-jobs-loading", role: "status" }, "Reading jobs\u2026") : null, rows !== null && shown.length === 0 ? /* @__PURE__ */ import_react12.default.createElement("p", { className: "hx-jobs-empty", role: "status" }, pathFilter === "all" ? tabEmpty(current) : "No roles on this path.") : null, rows !== null && shown.length > 0 ? /* @__PURE__ */ import_react12.default.createElement("div", { className: "hx-jobs-rows", role: "list" }, shown.map((row, index) => /* @__PURE__ */ import_react12.default.createElement(
    JobRow,
    {
      key: typeof row.app_id === "string" && row.app_id ? row.app_id : `${row.company ?? "row"}-${index}`,
      row,
      tab: current,
      busy,
      onOpen: () => openRow(row),
      onAction: (event, action) => runRowAction(event, row, action)
    }
  ))) : null);
}
function WatchStrip({ watch, select }) {
  const parts = watchSummary(watch);
  if (!parts) return null;
  const line = [parts.last, [parts.read, parts.found].filter(Boolean).join(" \xB7 ")].filter(Boolean).join(" \xB7 ");
  return /* @__PURE__ */ import_react12.default.createElement("section", { className: "hx-jobs-watch", "aria-label": "The watch" }, /* @__PURE__ */ import_react12.default.createElement("span", { className: "hx-jobs-watch-icon", "aria-hidden": "true" }, /* @__PURE__ */ import_react12.default.createElement(Icon, { name: "clock", size: 16 })), /* @__PURE__ */ import_react12.default.createElement("div", { className: "hx-jobs-watch-text" }, /* @__PURE__ */ import_react12.default.createElement("strong", { className: "hx-jobs-watch-title" }, "The watch"), /* @__PURE__ */ import_react12.default.createElement("span", { className: "hx-jobs-watch-line" }, line)), /* @__PURE__ */ import_react12.default.createElement("div", { className: "hx-jobs-watch-side" }, /* @__PURE__ */ import_react12.default.createElement("span", { className: "hx-jobs-next" }, parts.next), /* @__PURE__ */ import_react12.default.createElement("button", { type: "button", className: "hx-jobs-link", onClick: () => go("/looks", select) }, "Where Hax looks")));
}
function JobRow({ row, tab, busy, onOpen, onAction }) {
  const appId = typeof row?.app_id === "string" ? row.app_id : "";
  const quiet = rowQuiet(row);
  const flags = rowFlags(row);
  const answer2 = typeof row?.answer === "string" ? row.answer.trim() : "";
  const actions = rowActions(tab, row);
  const rowBusy = Boolean(busy && appId && busy.startsWith(`${appId}:`));
  const busyAction = rowBusy ? busy.slice(appId.length + 1) : "";
  const names = /* @__PURE__ */ import_react12.default.createElement(import_react12.default.Fragment, null, /* @__PURE__ */ import_react12.default.createElement("span", { className: "hx-jrow-co" }, row.company || "Unknown employer"), /* @__PURE__ */ import_react12.default.createElement("span", { className: "hx-jrow-role" }, row.role || "Role"), quiet ? /* @__PURE__ */ import_react12.default.createElement("span", { className: "hx-jrow-quiet", title: quiet }, quiet) : null);
  return /* @__PURE__ */ import_react12.default.createElement("div", { className: `hx-jrow${rowBusy ? " is-busy" : ""}`, role: "listitem", "aria-busy": rowBusy ? "true" : void 0 }, appId ? /* @__PURE__ */ import_react12.default.createElement("button", { type: "button", className: "hx-jrow-main", onClick: onOpen }, names) : /* @__PURE__ */ import_react12.default.createElement("div", { className: "hx-jrow-main" }, names), /* @__PURE__ */ import_react12.default.createElement("div", { className: "hx-jrow-side" }, flags.length ? /* @__PURE__ */ import_react12.default.createElement("span", { className: "hx-jrow-flags" }, flags.map((f, i) => /* @__PURE__ */ import_react12.default.createElement("span", { key: `${f.kind}-${i}`, className: `hx-job-flag${f.hot ? " is-hot" : ""}` }, f.label))) : null, answer2 ? /* @__PURE__ */ import_react12.default.createElement("span", { className: "hx-jrow-answer", title: answer2 }, answer2) : null), actions.length ? /* @__PURE__ */ import_react12.default.createElement("div", { className: "hx-jrow-acts" }, actions.map((action) => /* @__PURE__ */ import_react12.default.createElement(
    "button",
    {
      key: action.id,
      type: "button",
      className: `btn small${action.primary ? " primary" : ""}${action.quiet ? " quiet" : ""}`,
      disabled: Boolean(busy),
      onClick: (event) => onAction(event, action)
    },
    busyAction === action.id ? "Working\u2026" : action.label
  ))) : null);
}

// app/Job.jsx
var import_react13 = __toESM(require("react"), 1);
var PAGES = [
  { id: "overview", label: "Overview" },
  { id: "checked", label: "How Hax checked it" },
  { id: "papers", label: "What goes out" },
  { id: "applying", label: "Applying" },
  { id: "after", label: "After" }
];
var EMPTY_ROLE = {};
function JobPage({ select }) {
  const { id } = useParams();
  const appId = typeof id === "string" ? id : "";
  useApp();
  const [role, setRole] = (0, import_react13.useState)(null);
  const [row, setRow] = (0, import_react13.useState)(null);
  const [loading, setLoading] = (0, import_react13.useState)(true);
  const [error, setError] = (0, import_react13.useState)(null);
  const [tab, setTab] = (0, import_react13.useState)("overview");
  const [note, setNote] = (0, import_react13.useState)(null);
  const [actionError, setActionError] = (0, import_react13.useState)(null);
  const [busy, setBusy] = (0, import_react13.useState)(null);
  const timers = (0, import_react13.useRef)([]);
  const seq = (0, import_react13.useRef)(0);
  const appRef = (0, import_react13.useRef)(appId);
  appRef.current = appId;
  const clearTimers = (0, import_react13.useCallback)(() => {
    for (const timer of timers.current) clearTimeout(timer);
    timers.current = [];
  }, []);
  (0, import_react13.useEffect)(() => () => clearTimers(), [clearTimers]);
  const load = (0, import_react13.useCallback)(async () => {
    const ticket = ++seq.current;
    if (!appId) {
      if (ticket === seq.current) {
        setRole(null);
        setRow(null);
        setError("No job was named.");
        setLoading(false);
      }
      return;
    }
    try {
      const read3 = await loadRole(appId);
      if (ticket !== seq.current) return;
      if (!read3 || typeof read3 !== "object" || Array.isArray(read3)) throw new Error("This job could not be read right now.");
      if (typeof read3.error === "string" && !read3.app_id && !read3.stage) throw new Error(read3.error);
      const next = { ...read3, app_id: read3.app_id || appId };
      setRole(next);
      setError(null);
      const hasPath = Boolean(next.path_name || next.path);
      const hasFacts = Array.isArray(next.facts) && next.facts.length > 0;
      if (!hasPath || !hasFacts) {
        const tabName = typeof next.tab === "string" && JOB_TAB_IDS.includes(next.tab) ? next.tab : "new";
        try {
          const snap = shapeJobs(await loadJobs(tabName));
          if (ticket === seq.current) setRow(snap.rows.find((r) => r && r.app_id === appId) || null);
        } catch {
          if (ticket === seq.current) setRow(null);
        }
      } else {
        setRow(null);
      }
    } catch (e) {
      if (ticket !== seq.current) return;
      setRole(null);
      setRow(null);
      setError(String(e?.message ?? e) || "This job could not be read right now.");
    } finally {
      if (ticket === seq.current) setLoading(false);
    }
  }, [appId]);
  (0, import_react13.useEffect)(() => {
    clearTimers();
    seq.current += 1;
    setRole(null);
    setRow(null);
    setError(null);
    setNote(null);
    setActionError(null);
    setBusy(null);
    setTab("overview");
    setLoading(true);
    load();
  }, [appId, load, clearTimers]);
  const refreshSoon = (0, import_react13.useCallback)(() => {
    clearTimers();
    const again = () => {
      load();
    };
    timers.current.push(setTimeout(again, 5e3));
    timers.current.push(setTimeout(again, 14e3));
  }, [clearTimers, load]);
  const runTask = async (opName, body = {}) => {
    if (!appId || busy) return;
    const startedApp = appId;
    setActionError(null);
    setBusy(opName);
    try {
      await op({ op: opName, app_id: appId, ...body });
      if (appRef.current !== startedApp) return;
      setNote(TASK_NOTE);
      refreshSoon();
    } catch (e) {
      if (appRef.current !== startedApp) return;
      setActionError("That did not finish. Try again when you can.");
      console.warn("haxjobs: job action failed", e);
    } finally {
      if (appRef.current === startedApp) setBusy(null);
    }
  };
  const runInstant = async (opName, body = {}, done = "") => {
    if (!appId || busy) return;
    const startedApp = appId;
    setActionError(null);
    setBusy(opName);
    try {
      await op({ op: opName, app_id: appId, ...body });
      if (appRef.current !== startedApp) return;
      setNote(done || null);
      await load();
    } catch (e) {
      if (appRef.current !== startedApp) return;
      setActionError("That did not finish. Try again when you can.");
      console.warn("haxjobs: job action failed", e);
    } finally {
      if (appRef.current === startedApp) setBusy(null);
    }
  };
  const runContest = async (gate, words2) => {
    if (!appId || busy) return false;
    const startedApp = appId;
    setActionError(null);
    setBusy("contest_gate");
    try {
      const out = await op({ op: "contest_gate", app_id: appId, gate, words: words2 });
      if (appRef.current !== startedApp) return true;
      if (out?.sessionId || out?.task || out?.op_kind === "task") {
        setNote(TASK_NOTE);
        refreshSoon();
      } else {
        setNote(null);
        await load();
      }
      return true;
    } catch (e) {
      if (appRef.current !== startedApp) return false;
      setActionError("That did not finish. Try again when you can.");
      console.warn("haxjobs: could not contest a gate", e);
      return false;
    } finally {
      if (appRef.current === startedApp) setBusy(null);
    }
  };
  const pathName = (0, import_react13.useMemo)(() => rolePathName(role, row, lines), [role, row, lines]);
  const facts = (0, import_react13.useMemo)(() => shapeFacts(role, row), [role, row]);
  const steps = (0, import_react13.useMemo)(() => assessSteps(role), [role]);
  const outList = (0, import_react13.useMemo)(() => outPapers(role), [role]);
  const claims = (0, import_react13.useMemo)(() => claimCounts(role), [role]);
  const sendPaper = (0, import_react13.useMemo)(() => {
    const paper = paperOf(role, "SEND.md");
    if (paper && typeof paper.text === "string") return paper;
    if (typeof role?.pack?.send === "string" && role.pack.send) return { name: "SEND.md", text: role.pack.send };
    return null;
  }, [role]);
  const sendFields = (0, import_react13.useMemo)(() => sendPaper ? parseSendFields(sendPaper.text) : [], [sendPaper]);
  const fitPaper = (0, import_react13.useMemo)(() => paperOf(role, "fit.md"), [role]);
  const assessPaper = (0, import_react13.useMemo)(() => paperOf(role, "assess.md"), [role]);
  const postingPaper = (0, import_react13.useMemo)(() => paperOf(role, "posting.md"), [role]);
  const applying = role?.applying && typeof role.applying === "object" && !Array.isArray(role.applying) ? role.applying : null;
  const applyingInfo = (0, import_react13.useMemo)(() => applyingCards(applying), [applying]);
  const applySteps = (0, import_react13.useMemo)(() => applyingSteps(applying), [applying]);
  const afterList = (0, import_react13.useMemo)(() => afterEvents(role), [role]);
  const peopleList = (0, import_react13.useMemo)(() => personRows(role?.people, people), [role, people]);
  const story = (0, import_react13.useMemo)(() => storyLines(role), [role]);
  const interview = (0, import_react13.useMemo)(() => paperOf(role, "interview.md"), [role]);
  const backTab = typeof role?.tab === "string" && JOB_TAB_IDS.includes(role.tab) ? role.tab : typeof row?.tab === "string" && JOB_TAB_IDS.includes(row.tab) ? row.tab : "new";
  const backPath = `/roles/${backTab}`;
  const viewText = fitPaper && typeof fitPaper.text === "string" && fitPaper.text.trim() && fitPaper.text || assessPaper && typeof assessPaper.text === "string" && assessPaper.text.trim() && assessPaper.text || "";
  const foundRole = role?.stage === "found";
  const notChecked = foundRole && steps.length === 0;
  const noRecords = !foundRole && steps.length === 0;
  const summary = !viewText && !notChecked && !noRecords ? assessSummary(role?.assess, steps) : "";
  const stateText = typeof role?.state === "string" && role.state.trim() || typeof row?.answer === "string" && row.answer.trim() || "";
  const ended = role?.ended && typeof role.ended === "object" ? role.ended : null;
  const endedWords = ended ? endedLabel(ended) : "";
  const endedWhen = ended && ended.on ? whenText(ended.on) : "";
  const track = trackSteps(role || EMPTY_ROLE);
  const displayCompany = typeof role?.company === "string" && role.company || typeof row?.company === "string" && row.company || "This employer";
  const displayRole = typeof role?.role === "string" && role.role || typeof row?.role === "string" && row.role || appId;
  const tabCounts = { checked: steps.length, papers: outList.length, applying: applySteps.length, after: afterList.length };
  return /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job" }, /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "hx-job-back", onClick: () => go(backPath, select) }, /* @__PURE__ */ import_react13.default.createElement(Icon, { name: "back", size: 14 }), /* @__PURE__ */ import_react13.default.createElement("span", null, "Jobs")), error ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-error" }, /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-alert", role: "alert" }, error), /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "btn small", onClick: () => {
    setLoading(true);
    load();
  } }, "Try again")) : null, !error && !role && loading ? /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-note", role: "status" }, "Reading the job\u2026") : null, !error && !role && !loading ? /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-note" }, "No job was named.") : null, role ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-layout" }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-main" }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-head" }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-head-main" }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-co" }, /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-co-name" }, displayCompany), pathName ? /* @__PURE__ */ import_react13.default.createElement(import_react13.default.Fragment, null, /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-sep", "aria-hidden": "true" }, "\xB7"), /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-path" }, pathName)) : null), /* @__PURE__ */ import_react13.default.createElement("h2", { className: "hx-job-title" }, displayRole)), safeUrl(role.url) ? /* @__PURE__ */ import_react13.default.createElement("a", { className: "hx-job-ext", href: safeUrl(role.url), target: "_blank", rel: "noreferrer noopener" }, "Open the advert ", /* @__PURE__ */ import_react13.default.createElement(Icon, { name: "external", size: 13 })) : null), /* @__PURE__ */ import_react13.default.createElement("ol", { className: "hx-job-track", "aria-label": "Where it stands" }, track.map((step) => /* @__PURE__ */ import_react13.default.createElement("li", { key: step.id, className: `is-${step.state}`, "aria-current": step.state === "now" ? "step" : void 0 }, step.label))), ended ? /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-ended", role: "status" }, "Ended: ", endedWords, endedWhen ? ` \xB7 ${endedWhen}` : "") : null, /* @__PURE__ */ import_react13.default.createElement("section", { className: "hx-job-standing", "aria-label": "Where it stands" }, stateText ? /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-state" }, stateText) : null), facts.length ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-cards", "aria-label": "The facts" }, facts.map((fact) => /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-fact", key: fact.label }, /* @__PURE__ */ import_react13.default.createElement("small", null, fact.label), /* @__PURE__ */ import_react13.default.createElement("b", null, fact.value)))) : null, /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-tabs", role: "tablist", "aria-label": "About this job" }, PAGES.map((page) => {
    const count = page.id === "overview" ? 0 : tabCounts[page.id] || 0;
    return /* @__PURE__ */ import_react13.default.createElement(
      "button",
      {
        key: page.id,
        type: "button",
        role: "tab",
        "aria-selected": tab === page.id,
        className: `hx-job-tab${tab === page.id ? " on" : ""}`,
        onClick: () => setTab(page.id)
      },
      /* @__PURE__ */ import_react13.default.createElement("span", null, page.label),
      count > 0 ? /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-tab-n" }, count) : null
    );
  })), note ? /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-tasknote", role: "status" }, note) : null, actionError ? /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-alert", role: "alert" }, actionError) : null, /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-pane", role: "tabpanel", "aria-label": PAGES.find((p) => p.id === tab)?.label || "Overview" }, tab === "overview" ? /* @__PURE__ */ import_react13.default.createElement(OverviewTab, { role, viewText, summary, posting: postingPaper, notChecked, noRecords, busy, runTask, runInstant }) : null, tab === "checked" ? /* @__PURE__ */ import_react13.default.createElement(CheckedTab, { role, steps, notChecked, noRecords, busy, runTask, runInstant, runContest }) : null, tab === "papers" ? /* @__PURE__ */ import_react13.default.createElement(PapersTab, { role, outList, claims, sendFields, busy, runTask }) : null, tab === "applying" ? /* @__PURE__ */ import_react13.default.createElement(ApplyingTab, { role, cards: applyingInfo, steps: applySteps, busy, runTask, runInstant }) : null, tab === "after" ? /* @__PURE__ */ import_react13.default.createElement(AfterTab, { role, events: afterList, people: peopleList, interview, select }) : null)), /* @__PURE__ */ import_react13.default.createElement("aside", { className: "hx-job-side", "aria-label": "Around this job" }, /* @__PURE__ */ import_react13.default.createElement(SideRail, { people: peopleList, story, select }))) : null);
}
function OverviewTab({ role, viewText, summary, posting, notChecked, noRecords, busy, runTask, runInstant }) {
  return /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-overview" }, notChecked ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-notchecked" }, /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-lead" }, "Not checked yet"), /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-pane-note" }, "Hax checks it against your record and your rules before anything is drafted. Nothing is sent without your say."), canCheck(role) ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-acts" }, /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "btn primary small", disabled: Boolean(busy), onClick: () => runTask("check_role") }, busy === "check_role" ? "Checking\u2026" : "Check it"), /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "btn small", disabled: Boolean(busy), onClick: () => runInstant("not_for_me", {}, "Put aside.") }, "Not for me")) : null) : viewText ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-view" }, /* @__PURE__ */ import_react13.default.createElement(Markdown, { text: viewText })) : summary ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-summary" }, /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-summary-text" }, summary)) : noRecords ? /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-pane-note" }, "Hax kept no check record for this job; its notes predate the assess records.") : /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-pane-note" }, "Hax has not written a view of this job yet."), posting && typeof posting.text === "string" && posting.text.trim() ? /* @__PURE__ */ import_react13.default.createElement("details", { className: "hx-job-fold" }, /* @__PURE__ */ import_react13.default.createElement("summary", null, "The advert"), /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-fold-body" }, /* @__PURE__ */ import_react13.default.createElement(Markdown, { text: posting.text }))) : null);
}
function CheckedTab({ role, steps, notChecked, noRecords, busy, runTask, runInstant, runContest }) {
  const [openStep, setOpenStep] = (0, import_react13.useState)(null);
  const [words2, setWords] = (0, import_react13.useState)("");
  const [gate, setGate] = (0, import_react13.useState)("");
  if (notChecked) {
    return /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-notchecked" }, /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-lead" }, "Not checked yet"), /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-pane-note" }, "Checking runs in code: the advert saved and read into facts, a second blind reader, legitimacy, what kind of work it is, your gates, your evidence for each duty, a score, three reasons against, and a fresh review."), canCheck(role) ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-acts" }, /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "btn primary small", disabled: Boolean(busy), onClick: () => runTask("check_role") }, busy === "check_role" ? "Checking\u2026" : "Check it"), /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "btn small", disabled: Boolean(busy), onClick: () => runInstant("not_for_me", {}, "Put aside.") }, "Not for me")) : null);
  }
  if (noRecords || !steps.length) {
    return /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-checked" }, /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-pane-note" }, "Hax kept no check record for this job; its notes predate the assess records."));
  }
  const submit = async (failed) => {
    const chosen = failed.some((g) => g.id === gate) ? gate : failed[0]?.id || "";
    const text = words2.trim();
    if (!chosen || !text) return;
    const ok = await runContest(chosen, text);
    if (ok) {
      setOpenStep(null);
      setWords("");
      setGate("");
    }
  };
  return /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-checked" }, /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-checked-by" }, "Each step is a record, and a stopped step can be corrected."), /* @__PURE__ */ import_react13.default.createElement("ol", { className: "hx-job-chain" }, steps.map((step, index) => {
    const key = `${step.step || "step"}-${index}`;
    const res = stepResult(step);
    const gates = Array.isArray(step.gates) ? step.gates.filter((g) => g && typeof g === "object") : [];
    const failed = failedGates(step);
    const stopped = res.key === "fail";
    const meta = stepMeta(step);
    const contested = contestedWords(step);
    const record = recordOf(step);
    const open = openStep === key;
    const showContest = stopped && failed.length > 0;
    return /* @__PURE__ */ import_react13.default.createElement("li", { key, className: `hx-job-step is-${res.key}` }, /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-symbol", "aria-hidden": "true" }, res.glyph), /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-step-body" }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-step-head" }, /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-step-label" }, stepLabel(step)), /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-step-res" }, res.label)), step.detail ? /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-step-detail" }, step.detail) : null, meta ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-step-meta" }, meta) : null, contested ? /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-contested" }, /* @__PURE__ */ import_react13.default.createElement("b", null, "Your words:"), " ", contested) : null, gates.length ? /* @__PURE__ */ import_react13.default.createElement("ul", { className: "hx-job-gates" }, gates.map((item, gateIndex) => {
      const result = stepResult(item);
      const gateWords = contestedWords(item);
      return /* @__PURE__ */ import_react13.default.createElement("li", { key: `${item.gate || gateIndex}`, className: `hx-job-gate${result.key === "fail" ? " is-fail" : ""}` }, /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-gate-name" }, item.label || item.gate || "Gate"), /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-gate-res" }, result.label), item.detail ? /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-gate-detail" }, item.detail) : null, gateWords ? /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-contested" }, /* @__PURE__ */ import_react13.default.createElement("b", null, "Your words:"), " ", gateWords) : null);
    })) : null, showContest || record ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-step-acts" }, showContest ? /* @__PURE__ */ import_react13.default.createElement(
      "button",
      {
        type: "button",
        className: "btn small",
        disabled: Boolean(busy),
        onClick: () => {
          setOpenStep(open ? null : key);
          setWords("");
          setGate(failed[0]?.id || "");
        }
      },
      "That's not right"
    ) : null, record ? /* @__PURE__ */ import_react13.default.createElement("details", { className: "hx-job-record" }, /* @__PURE__ */ import_react13.default.createElement("summary", null, "Show the record"), /* @__PURE__ */ import_react13.default.createElement("pre", { className: "hx-job-record-pre" }, record)) : null) : null, open && showContest ? /* @__PURE__ */ import_react13.default.createElement("form", { className: "hx-job-contest", onSubmit: (event) => {
      event.preventDefault();
      submit(failed);
    } }, failed.length > 1 ? /* @__PURE__ */ import_react13.default.createElement("select", { "aria-label": "Which gate is not right", value: gate, onChange: (event) => setGate(event.target.value) }, failed.map((item) => /* @__PURE__ */ import_react13.default.createElement("option", { key: item.id, value: item.id }, item.label))) : null, /* @__PURE__ */ import_react13.default.createElement(
      "input",
      {
        value: words2,
        onChange: (event) => setWords(event.target.value),
        placeholder: "In your words: what is not right?",
        "aria-label": `What is not right about ${stepLabel(step)}`,
        maxLength: 1e3
      }
    ), /* @__PURE__ */ import_react13.default.createElement("button", { type: "submit", className: "btn small primary", disabled: !words2.trim() || Boolean(busy) }, busy === "contest_gate" ? "Sending\u2026" : "Send to Hax"), /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "btn small quiet", onClick: () => {
      setOpenStep(null);
      setWords("");
      setGate("");
    } }, "Cancel")) : null));
  })));
}
function PapersTab({ role, outList, claims, sendFields, busy, runTask }) {
  if (!outList.length) {
    return /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-papers-empty" }, /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-pane-note" }, "Nothing is packed yet. Get it ready, and Hax drafts the answers and any cover note from your record, tailors your CV to one page, and lists every field the form will ask, with who answers it. Nothing is sent."), canGetReady(role) ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-acts" }, /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "btn primary small", disabled: Boolean(busy), onClick: () => runTask("onboard_pack") }, busy === "onboard_pack" ? "Getting it ready\u2026" : "Get it ready")) : null);
  }
  const showWho = sendFields.some((field) => field.who);
  const whoClass = (who) => who === "only you" ? " is-you" : who === "you confirm" ? " is-confirm" : "";
  return /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-papers" }, outList.map((paper) => /* @__PURE__ */ import_react13.default.createElement("details", { key: paper.file, className: "hx-job-paper" }, /* @__PURE__ */ import_react13.default.createElement("summary", null, /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-paper-title" }, paper.title), /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-paper-file" }, paper.file)), /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-paper-body" }, paper.cut ? /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-hint" }, "This paper is cut here; the rest is in its file in the pack.") : null, /* @__PURE__ */ import_react13.default.createElement(Markdown, { text: paper.text })))), /* @__PURE__ */ import_react13.default.createElement("h3", { className: "hx-job-sub" }, "Where each claim comes from"), claims.length ? /* @__PURE__ */ import_react13.default.createElement(import_react13.default.Fragment, null, /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-pane-note" }, claims.length, " ", claims.length === 1 ? "source" : "sources", " named in the claim tags of these papers."), /* @__PURE__ */ import_react13.default.createElement("ul", { className: "hx-job-claims" }, claims.map((claim) => /* @__PURE__ */ import_react13.default.createElement("li", { key: claim.path, className: "hx-job-claim" }, /* @__PURE__ */ import_react13.default.createElement("code", null, claim.path), /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-claim-n" }, claim.count))))) : /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-pane-note" }, "No claim tags in these papers."), sendFields.length ? /* @__PURE__ */ import_react13.default.createElement(import_react13.default.Fragment, null, /* @__PURE__ */ import_react13.default.createElement("h3", { className: "hx-job-sub" }, "Every form field, and who answers it"), /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-tablewrap" }, /* @__PURE__ */ import_react13.default.createElement("table", { className: "hx-job-table" }, /* @__PURE__ */ import_react13.default.createElement("thead", null, /* @__PURE__ */ import_react13.default.createElement("tr", null, /* @__PURE__ */ import_react13.default.createElement("th", null, "Field"), /* @__PURE__ */ import_react13.default.createElement("th", null, "Answer"), showWho ? /* @__PURE__ */ import_react13.default.createElement("th", null, "Who answers") : null)), /* @__PURE__ */ import_react13.default.createElement("tbody", null, sendFields.map((field, index) => /* @__PURE__ */ import_react13.default.createElement("tr", { key: `${index}-${field.field}` }, /* @__PURE__ */ import_react13.default.createElement("td", null, field.field), /* @__PURE__ */ import_react13.default.createElement("td", null, field.answer || "Not given"), showWho ? /* @__PURE__ */ import_react13.default.createElement("td", { className: `who${whoClass(field.who)}` }, field.who || "Not set") : null)))))) : null);
}
function ApplyingTab({ role, cards, steps, busy, runTask, runInstant }) {
  const walk = canWalk(role);
  const sent = canMarkSent(role);
  const hasBlock = cards.length > 0 || steps.length > 0;
  const emptyNote = role.ended ? "This job has ended, so nothing is being filled." : walk ? "Nothing has been filled yet. Walk me through it, and Hax fills the form in your browser, reads every field back, and stops before Submit. Only you press it." : stageN(role) < 5 ? "Nothing is being filled yet. Once it is packed, Hax fills the form in your browser, reads every field back, and stops before Submit. Only you press it." : "There is no fill record for this application here.";
  return /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-applying" }, cards.length ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-cards" }, cards.map((card) => /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-fact", key: card.label }, /* @__PURE__ */ import_react13.default.createElement("small", null, card.label), /* @__PURE__ */ import_react13.default.createElement("b", null, card.value)))) : null, steps.length ? /* @__PURE__ */ import_react13.default.createElement("ol", { className: "hx-job-chain" }, steps.map((step, index) => /* @__PURE__ */ import_react13.default.createElement("li", { key: `${index}-${step.text}`, className: `hx-job-step is-${step.key}` }, /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-symbol", "aria-hidden": "true" }, step.glyph), /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-step-body" }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-step-head" }, /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-step-label" }, step.text || "Step"), /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-step-res" }, step.label)), step.when ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-step-meta" }, step.when) : null)))) : null, !hasBlock ? /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-pane-note" }, emptyNote) : null, walk || sent ? /* @__PURE__ */ import_react13.default.createElement(import_react13.default.Fragment, null, /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-acts" }, walk ? /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "btn primary small", disabled: Boolean(busy), onClick: () => runTask("walk_application") }, busy === "walk_application" ? "Starting\u2026" : "Walk me through it") : null, sent ? /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "btn small", disabled: Boolean(busy), onClick: () => runInstant("mark_sent", {}, "Marked as sent.") }, busy === "mark_sent" ? "Marking\u2026" : "I sent it") : null), /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-hint" }, walk ? "Walk me through it opens the form in your browser; Hax fills what your record knows, asks you for the rest, and reads every field back. Only you press Submit." : "", walk && sent ? " " : "", sent ? "I sent it records that you pressed Submit on the site; it does not send anything." : "")) : null);
}
function AfterTab({ role, events, people: people2, interview, select }) {
  const ended = role.ended && typeof role.ended === "object" ? role.ended : null;
  const endedWords = ended ? endedLabel(ended) : "";
  const endedWhen = ended && ended.on ? whenText(ended.on) : "";
  const empty = !events.length && !people2.length && !interview && !ended;
  return /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-after" }, ended ? /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-ended", role: "status" }, "Ended: ", endedWords, endedWhen ? ` \xB7 ${endedWhen}` : "") : null, events.length ? /* @__PURE__ */ import_react13.default.createElement("ul", { className: "hx-job-after-list" }, events.map((event, index) => /* @__PURE__ */ import_react13.default.createElement("li", { key: `${index}-${event.when}-${event.kind}`, className: "hx-job-after-item" }, /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-after-when" }, event.when), /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-after-body" }, event.kind ? /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-after-kind" }, event.kind) : null, event.text ? /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-after-text" }, event.text) : null, event.fields.length ? /* @__PURE__ */ import_react13.default.createElement("dl", { className: "hx-job-after-fields" }, event.fields.map((field) => /* @__PURE__ */ import_react13.default.createElement(import_react13.default.Fragment, { key: field.label }, /* @__PURE__ */ import_react13.default.createElement("dt", null, field.label), /* @__PURE__ */ import_react13.default.createElement("dd", null, field.value)))) : null)))) : null, people2.length ? /* @__PURE__ */ import_react13.default.createElement(PeopleList, { people: people2, select, label: "People on this job" }) : null, interview && typeof interview.text === "string" && interview.text.trim() ? /* @__PURE__ */ import_react13.default.createElement("details", { className: "hx-job-paper" }, /* @__PURE__ */ import_react13.default.createElement("summary", null, /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-paper-title" }, "Interview preparation"), /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-paper-file" }, "interview.md")), /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-paper-body" }, /* @__PURE__ */ import_react13.default.createElement(Markdown, { text: interview.text }))) : null, empty ? /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-pane-note" }, stageN(role) < 5 ? "Nothing after sending yet. Once it is sent, replies, interview preparation and how it ended appear here." : "Nothing recorded after sending yet. Replies, interview preparation and how it ended appear here as they come in.") : null);
}
function PeopleList({ people: people2, select, label = "People" }) {
  return /* @__PURE__ */ import_react13.default.createElement("section", { className: "hx-job-people-box", "aria-label": label }, /* @__PURE__ */ import_react13.default.createElement("h3", { className: "hx-job-sub" }, "People"), /* @__PURE__ */ import_react13.default.createElement("div", { className: "hx-job-people" }, people2.map((person2) => /* @__PURE__ */ import_react13.default.createElement(
    "button",
    {
      key: person2.id,
      type: "button",
      className: "hx-job-person",
      onClick: () => go(`/p/${encodeURIComponent(person2.id)}`, select)
    },
    /* @__PURE__ */ import_react13.default.createElement(Icon, { name: "person", size: 15 }),
    /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-person-text" }, /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-person-name" }, person2.name), person2.sub ? /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-person-sub" }, person2.sub) : null)
  ))));
}
function SideRail({ people: people2, story, select }) {
  return /* @__PURE__ */ import_react13.default.createElement(import_react13.default.Fragment, null, people2.length ? /* @__PURE__ */ import_react13.default.createElement(PeopleList, { people: people2, select }) : null, story.length ? /* @__PURE__ */ import_react13.default.createElement("section", { className: "hx-job-side-box", "aria-label": "What happened" }, /* @__PURE__ */ import_react13.default.createElement("h3", { className: "hx-job-side-head" }, "What happened"), /* @__PURE__ */ import_react13.default.createElement("ol", { className: "hx-job-story" }, story.map((item, index) => /* @__PURE__ */ import_react13.default.createElement("li", { key: `${index}-${item.when}-${item.text}`, className: "hx-job-story-item" }, /* @__PURE__ */ import_react13.default.createElement("time", { className: "hx-job-story-when" }, item.when), /* @__PURE__ */ import_react13.default.createElement("span", { className: "hx-job-story-text" }, item.text))))) : null, /* @__PURE__ */ import_react13.default.createElement("section", { className: "hx-job-side-box", "aria-label": "Talk about it" }, /* @__PURE__ */ import_react13.default.createElement("h3", { className: "hx-job-side-head" }, "Talk about it"), /* @__PURE__ */ import_react13.default.createElement("p", { className: "hx-job-side-note" }, "Talk about this job with Hax in Your search."), /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "hx-job-side-link", onClick: () => go("/", select) }, "Open Your search")));
}

// app/look.js
var import_react14 = require("react");
var SKIN_KEY = "haxjobs.skin.v1";
var MOTION_KEY = "haxjobs.motion.v1";
var SKINS2 = /* @__PURE__ */ new Set(["hax", "paper", "slate", "moss", "contrast"]);
var readKey = (k, d) => {
  try {
    return globalThis.localStorage?.getItem(k) ?? d;
  } catch {
    return d;
  }
};
var writeKey = (k, v) => {
  try {
    globalThis.localStorage?.setItem(k, v);
  } catch {
  }
};
var querySkin = () => {
  try {
    return new URLSearchParams(globalThis.location?.search).get("hjskin");
  } catch {
    return null;
  }
};
var look = { skin: SKINS2.has(querySkin()) ? querySkin() : SKINS2.has(readKey(SKIN_KEY, "hax")) ? readKey(SKIN_KEY, "hax") : "hax", motion: readKey(MOTION_KEY, "Full") };
var listeners2 = /* @__PURE__ */ new Set();
var lookStore = {
  subscribe(l) {
    listeners2.add(l);
    return () => listeners2.delete(l);
  },
  getSnapshot() {
    return look;
  },
  setSkin(skin) {
    if (!SKINS2.has(skin)) return;
    writeKey(SKIN_KEY, skin);
    look = { ...look, skin };
    for (const l of [...listeners2]) l();
  },
  setMotion(motion8) {
    writeKey(MOTION_KEY, motion8);
    look = { ...look, motion: motion8 };
    for (const l of [...listeners2]) l();
  }
};
function useLook() {
  return (0, import_react14.useSyncExternalStore)(lookStore.subscribe, lookStore.getSnapshot, lookStore.getSnapshot);
}
function schemeOf(useTheme) {
  const scheme = typeof useTheme === "function" ? useTheme((s) => s?.active?.colorScheme) : null;
  return scheme === "light" ? "light" : "dark";
}

// app/Place.jsx
var import_fonts = __toESM(require_fonts(), 1);
var import_styles = __toESM(require_styles(), 1);
var import_hax = __toESM(require_hax(), 1);
var import_themes = __toESM(require_themes(), 1);
var import_app = __toESM(require_app(), 1);
var import_places3 = __toESM(require_places(), 1);
var import_jobs3 = __toESM(require_jobs(), 1);
var import_run = __toESM(require_run(), 1);
var CSS = [import_fonts.default, import_styles.default, import_hax.default, import_themes.default, import_app.default, import_places3.default, import_jobs3.default].join("\n");
function Style() {
  return /* @__PURE__ */ import_react15.default.createElement("style", null, CSS);
}
function PlaceFrame({ place, useTheme, select, extra = null, crumb = null, useDocumentPortal, useDocumentViewport, children }) {
  const theme = schemeOf(useTheme);
  const { skin, motion: motion8 } = useLook();
  useApp();
  return /* @__PURE__ */ import_react15.default.createElement(import_framer_motion7.MotionConfig, { reducedMotion: motion8 === "Off" ? "always" : "user" }, /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-app hx-place", "data-theme": theme, "data-skin": skin, "data-place": place.id }, /* @__PURE__ */ import_react15.default.createElement(Style, null), /* @__PURE__ */ import_react15.default.createElement("header", { className: "hx-top hx-place-head" }, crumb ? /* @__PURE__ */ import_react15.default.createElement("nav", { className: "hx-place-crumb", "aria-label": "Where you are" }, /* @__PURE__ */ import_react15.default.createElement("button", { type: "button", className: "hx-place-up", onClick: () => go(place.home, select) }, place.label), /* @__PURE__ */ import_react15.default.createElement("span", { "aria-hidden": "true" }, "\u203A"), /* @__PURE__ */ import_react15.default.createElement("h1", { className: "hx-place-title ellipsis" }, crumb)) : /* @__PURE__ */ import_react15.default.createElement("h1", { className: "hx-place-title" }, place.label), /* @__PURE__ */ import_react15.default.createElement(ProfileLabel, null), extra, /* @__PURE__ */ import_react15.default.createElement("span", { className: "grow" }), /* @__PURE__ */ import_react15.default.createElement(ForYou, { select, theme, skin, useDocumentPortal, useDocumentViewport })), /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-page" }, children)));
}
var KIND_LABEL = { yes: "Approve", question: "Answer", errand: "Your task" };
function ForYou({ select, theme, skin, useDocumentPortal, useDocumentViewport }) {
  const usePortal = typeof useDocumentPortal === "function" ? useDocumentPortal : () => null;
  const useViewport = typeof useDocumentViewport === "function" ? useDocumentViewport : () => null;
  const Portal = usePortal();
  const viewport = useViewport();
  const { data, foryouError } = useApp();
  const shape2 = (0, import_react15.useMemo)(() => shapeForyou(data?.foryou), [data?.foryou]);
  const { items, urgent, unread } = forYouCount(data?.foryou);
  const [open, setOpen] = (0, import_react15.useState)(false);
  const [folds, setFolds] = (0, import_react15.useState)(() => loadFolds());
  const [openId, setOpenId] = (0, import_react15.useState)(null);
  const [showAway, setShowAway] = (0, import_react15.useState)(false);
  const [replies, setReplies] = (0, import_react15.useState)({});
  const [note, setNote] = (0, import_react15.useState)(null);
  const [popup, setPopup] = (0, import_react15.useState)(null);
  const [poppedIds, setPoppedIds] = (0, import_react15.useState)(() => loadPopped());
  const [focusId, setFocusId] = (0, import_react15.useState)(null);
  const [paper, setPaper] = (0, import_react15.useState)(null);
  const cardRefs = (0, import_react15.useRef)(/* @__PURE__ */ new Map());
  const lastSeenKey = (0, import_react15.useRef)("");
  const compact = typeof viewport?.width === "number" && viewport.width < 560;
  (0, import_react15.useEffect)(() => {
    appStore.refreshForyou();
    const onFocus = () => {
      appStore.refreshForyou();
    };
    const timer = setInterval(() => {
      appStore.refreshForyou();
    }, 12e3);
    globalThis.addEventListener?.("focus", onFocus);
    return () => {
      clearInterval(timer);
      globalThis.removeEventListener?.("focus", onFocus);
    };
  }, []);
  (0, import_react15.useEffect)(() => {
    const openNow = () => setOpen(true);
    globalThis.addEventListener?.("haxjobs:open-foryou", openNow);
    return () => globalThis.removeEventListener?.("haxjobs:open-foryou", openNow);
  }, []);
  (0, import_react15.useEffect)(() => {
    if (!open) return;
    appStore.refreshForyou();
  }, [open]);
  const unseenKey = open ? unseenIds(shape2).join("\0") : "";
  (0, import_react15.useEffect)(() => {
    if (!open) {
      lastSeenKey.current = "";
      return;
    }
    if (!unseenKey || lastSeenKey.current === unseenKey) return;
    lastSeenKey.current = unseenKey;
    const ids = unseenKey.split("\0");
    let live = true;
    const mark = async () => {
      try {
        for (let i = 0; i < ids.length; i += 200) await op({ op: "seen_foryou", ids: ids.slice(i, i + 200) });
        if (live) await appStore.refreshForyou();
      } catch (e) {
        if (live) setNote("Could not mark For you as seen. Try again when you can.");
        console.warn("haxjobs: could not mark For you seen", e);
      }
    };
    mark();
    return () => {
      live = false;
    };
  }, [open, unseenKey]);
  (0, import_react15.useEffect)(() => {
    if (open) {
      if (popup) setPopup(null);
      return;
    }
    if (popup) return;
    const next = urgentPopup(shape2, poppedIds, false);
    if (!next) return;
    setPoppedIds(markPopped(void 0, next.id, poppedIds));
    setPopup(next);
  }, [open, shape2, poppedIds, popup]);
  (0, import_react15.useEffect)(() => {
    if (!open || !focusId) return;
    setOpenId(focusId);
    const el = cardRefs.current.get(focusId);
    el?.scrollIntoView?.({ block: "nearest" });
    setFocusId(null);
  }, [open, focusId, folds.needs]);
  const refresh = async () => {
    try {
      await appStore.refreshForyou();
    } catch {
    }
  };
  const runOp = async (body) => {
    setNote(null);
    try {
      await op(body);
      await refresh();
      return true;
    } catch (e) {
      setNote("That did not finish. Try again when you can.");
      console.warn("haxjobs: For you action failed", e);
      return false;
    }
  };
  const toggleFold = (name) => {
    setFolds((prev) => saveFolds(void 0, { ...prev, [name]: !prev[name] }));
  };
  const closeSheet = () => {
    setOpen(false);
    setPaper(null);
  };
  const onKeyDownCapture = (event) => {
    if (event?.key !== "Escape") return;
    if (paper) {
      event.stopPropagation?.();
      setPaper(null);
      return;
    }
    if (open) {
      event.stopPropagation?.();
      setOpen(false);
      return;
    }
    if (popup) setPopup(null);
  };
  const openGo = (item) => {
    const path = goPath(item?.go);
    if (!path) return;
    try {
      go(path, select);
    } catch {
    }
    setOpen(false);
    setPaper(null);
  };
  const runAnswerOp = async (need, answer2) => {
    const spec = answer2?.op;
    if (spec && typeof spec === "object" && typeof spec.name === "string") {
      const { name, ...rest } = spec;
      return runOp({ op: name, ...rest });
    }
    if (typeof spec === "string" && spec) {
      return runOp({ op: spec, ...need.app_id ? { app_id: need.app_id } : {} });
    }
    return false;
  };
  const answerNeed = async (need, answer2) => {
    setNote(null);
    if (answer2?.open) {
      try {
        if (!need.app_id) throw new Error("that need names no role");
        const role = await loadRole(need.app_id);
        const found = (role?.papers ?? []).find((p) => p?.name === answer2.open);
        if (!found) throw new Error(`paper ${answer2.open} is not there`);
        setOpenId(need.id);
        setPaper({ name: found.name, title: found.label || found.name, text: found.text || "" });
      } catch (e) {
        setNote("That paper could not be opened right now. Try again when you can.");
        console.warn("haxjobs: could not open the paper", e);
      }
      return;
    }
    if (answer2?.op) {
      await runAnswerOp(need, answer2);
      return;
    }
    try {
      if (String(need.id).startsWith("question:")) {
        const q = parseQuestionId(need.id);
        if (!q) throw new Error("that question id is not readable");
        const label = typeof answer2?.reply === "string" && answer2.reply ? answer2.reply : typeof answer2?.label === "string" ? answer2.label : "";
        if (!label) throw new Error("there is no answer to send");
        await answerQuestion({ ...q, selected: [label] });
      } else if (isPrefixReply(answer2?.reply)) {
        setOpenId(need.id);
        setReplies((prev) => ({ ...prev, [need.id]: answer2.reply }));
      } else {
        const text = typeof answer2?.reply === "string" && answer2.reply.trim() ? answer2.reply : typeof answer2?.label === "string" ? answer2.label : "";
        if (!text.trim()) throw new Error("there is no answer to send");
        await sendReply(text, homeSession.chosen());
      }
      await refresh();
    } catch (e) {
      setNote("That did not finish. Try again when you can.");
      console.warn("haxjobs: could not answer For you", e);
    }
  };
  const submitReply = async (need) => {
    const text = String(replies[need.id] ?? "").trim();
    if (!text) return;
    setNote(null);
    try {
      if (String(need.id).startsWith("question:")) {
        const q = parseQuestionId(need.id);
        if (!q) throw new Error("that question id is not readable");
        await answerQuestion({ ...q, text });
      } else {
        await sendReply(text, homeSession.chosen());
      }
      setReplies((prev) => ({ ...prev, [need.id]: "" }));
      await refresh();
    } catch (e) {
      setNote("That did not finish. Try again when you can.");
      console.warn("haxjobs: could not send the reply", e);
    }
  };
  const showPopupCard = (id) => {
    setPopup(null);
    setFolds((prev) => prev.needs ? prev : saveFolds(void 0, { ...prev, needs: true }));
    setOpenId(id);
    setFocusId(id);
    setOpen(true);
  };
  const title = items ? `${items} waiting on you${urgent ? `, ${urgent} urgent` : ""}${unread ? `, ${unread} new from Hax` : ""}` : unread ? `${unread} new from Hax` : "Nothing waiting on you";
  const needCard = (need) => {
    const expanded = openId === need.id;
    const value = replies[need.id] ?? "";
    const goTo = goPath(need.go);
    return /* @__PURE__ */ import_react15.default.createElement(
      "div",
      {
        key: need.id,
        ref: (el) => {
          if (el) cardRefs.current.set(need.id, el);
          else cardRefs.current.delete(need.id);
        },
        className: `hx-fy-card${need.urgent === true ? " is-urgent" : ""}${expanded ? " is-open" : ""}`
      },
      /* @__PURE__ */ import_react15.default.createElement("button", { type: "button", className: "hx-fy-card-main", "aria-expanded": expanded, onClick: () => setOpenId(expanded ? null : need.id) }, /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-card-meta" }, /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-kind" }, need.kind_label || KIND_LABEL[need.kind] || "Waiting"), /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-work" }, need.work), need.when ? /* @__PURE__ */ import_react15.default.createElement("span", { className: `hx-fy-when${need.urgent === true ? " is-urgent" : ""}` }, need.when) : null), /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-card-title" }, /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-title-text" }, need.title || need.say), need.new === true ? /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-newtag" }, "New") : null)),
      /* @__PURE__ */ import_react15.default.createElement(
        "button",
        {
          type: "button",
          className: "hx-fy-x",
          "aria-label": "Put away for now",
          title: "Put away for now",
          onClick: (event) => {
            event.stopPropagation();
            runOp({ op: "put_away", id: need.id });
          }
        },
        "\xD7"
      ),
      expanded ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-fy-card-more" }, need.urgent === true && need.urgent_why ? /* @__PURE__ */ import_react15.default.createElement("p", { className: "hx-fy-urgwhy" }, need.urgent_why) : null, need.say ? /* @__PURE__ */ import_react15.default.createElement("p", { className: "hx-fy-say" }, need.say) : null, need.more ? /* @__PURE__ */ import_react15.default.createElement("p", { className: "hx-fy-why" }, need.more) : null, need.meanwhile ? /* @__PURE__ */ import_react15.default.createElement("p", { className: "hx-fy-meanwhile" }, need.meanwhile) : null, goTo ? /* @__PURE__ */ import_react15.default.createElement("button", { type: "button", className: "hx-fy-link hx-fy-open", onClick: () => openGo(need) }, need.go?.place === "job" ? "Open the job" : "Open") : null, (need.answers ?? []).length ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-fy-answers" }, need.answers.map((answer2, i) => /* @__PURE__ */ import_react15.default.createElement(
        "button",
        {
          type: "button",
          key: `${need.id}-a-${i}`,
          className: `hx-fy-btn${answer2?.primary ? " is-primary" : ""}`,
          onClick: () => answerNeed(need, answer2)
        },
        answer2?.label ?? answer2?.reply ?? "Send"
      ))) : null, /* @__PURE__ */ import_react15.default.createElement("form", { className: "hx-fy-reply", onSubmit: (event) => {
        event.preventDefault();
        submitReply(need);
      } }, /* @__PURE__ */ import_react15.default.createElement(
        "input",
        {
          value,
          onChange: (event) => setReplies((prev) => ({ ...prev, [need.id]: event.target.value })),
          placeholder: need.reply_hint || "Or tell Hax in your words",
          "aria-label": need.reply_hint || `Reply about ${need.title || need.work || "this"}`
        }
      ), /* @__PURE__ */ import_react15.default.createElement("button", { type: "submit", className: "hx-fy-btn is-primary", disabled: !value.trim() }, "Send"))) : null
    );
  };
  const button = /* @__PURE__ */ import_react15.default.createElement(
    "button",
    {
      type: "button",
      className: `hx-foryou${urgent ? " has-urgent" : ""}${unread ? " has-unread" : ""}${open ? " is-open" : ""}`,
      title,
      "aria-label": `For you: ${title}`,
      "aria-expanded": open,
      "aria-haspopup": "dialog",
      onClick: () => setOpen((v) => !v)
    },
    /* @__PURE__ */ import_react15.default.createElement(Icon, { name: "tray", size: 16 }),
    /* @__PURE__ */ import_react15.default.createElement("span", null, "For you"),
    items ? /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-foryou-count" }, items) : null,
    unread ? /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-foryou-dot", "aria-label": `${unread} new from Hax` }) : null
  );
  const layer = open || popup ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-fy-layer", "data-theme": theme, "data-skin": skin, "data-compact": compact ? "true" : void 0 }, popup && !open ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-fy-pop", role: "status", "aria-live": "polite" }, /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-fy-pop-head" }, /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-pop-tag" }, "Urgent"), /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-pop-work" }, popup.work), /* @__PURE__ */ import_react15.default.createElement("button", { type: "button", className: "hx-fy-x", "aria-label": "Dismiss", onClick: () => setPopup(null) }, "\xD7")), /* @__PURE__ */ import_react15.default.createElement("p", { className: "hx-fy-pop-title" }, popup.title || popup.say), /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-fy-pop-actions" }, /* @__PURE__ */ import_react15.default.createElement("button", { type: "button", className: "hx-fy-btn is-primary", onClick: () => showPopupCard(popup.id) }, "Show me"), /* @__PURE__ */ import_react15.default.createElement("button", { type: "button", className: "hx-fy-btn quiet", onClick: () => setPopup(null) }, "Later"))) : null, open ? /* @__PURE__ */ import_react15.default.createElement(import_react15.default.Fragment, null, /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-fy-scrim", "aria-hidden": "true", onClick: closeSheet }), /* @__PURE__ */ import_react15.default.createElement("aside", { className: "hx-fy-sheet", role: "dialog", "aria-modal": "true", "aria-label": "For you", onClick: (event) => event.stopPropagation() }, /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-fy-head" }, /* @__PURE__ */ import_react15.default.createElement("h2", null, "For you"), /* @__PURE__ */ import_react15.default.createElement("button", { type: "button", className: "hx-fy-x", "aria-label": "Close", title: "Close (Esc)", onClick: closeSheet }, "\u2715")), /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-fy-body" }, note ? /* @__PURE__ */ import_react15.default.createElement("p", { className: "hx-fy-note", role: "alert" }, note) : null, foryouError ? /* @__PURE__ */ import_react15.default.createElement("p", { className: "hx-fy-note", role: "status" }, "Could not refresh For you right now.") : null, paper ? /* @__PURE__ */ import_react15.default.createElement("section", { className: "hx-fy-paper", "aria-label": paper.title }, /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-fy-paper-head" }, /* @__PURE__ */ import_react15.default.createElement("strong", null, paper.title), /* @__PURE__ */ import_react15.default.createElement("button", { type: "button", className: "hx-fy-x", "aria-label": "Close the paper", title: "Close the paper", onClick: () => setPaper(null) }, "\u2715")), /* @__PURE__ */ import_react15.default.createElement("pre", { className: "hx-fy-paper-text" }, paper.text)) : null, /* @__PURE__ */ import_react15.default.createElement("section", { className: "hx-fy-sec", "aria-label": "Needs you" }, /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-fy-sec-head" }, /* @__PURE__ */ import_react15.default.createElement("button", { type: "button", className: "hx-fy-fold", "aria-expanded": folds.needs, onClick: () => toggleFold("needs") }, /* @__PURE__ */ import_react15.default.createElement("span", { className: `hx-fy-chev${folds.needs ? " is-open" : ""}` }, /* @__PURE__ */ import_react15.default.createElement(Icon, { name: "chev", size: 14 })), /* @__PURE__ */ import_react15.default.createElement("span", null, "Needs you"), /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-count" }, shape2.needsActive.length), shape2.urgent ? /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-urg" }, shape2.urgent, " urgent") : null)), folds.needs ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-fy-list" }, shape2.needsActive.length ? shape2.needsActive.map((need) => needCard(need)) : /* @__PURE__ */ import_react15.default.createElement("p", { className: "hx-fy-empty" }, "Nothing is waiting on you."), shape2.needsPutAway.length ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-fy-away" }, /* @__PURE__ */ import_react15.default.createElement("button", { type: "button", className: "hx-fy-link", "aria-expanded": showAway, onClick: () => setShowAway((v) => !v) }, showAway ? "Hide" : "Show", " ", shape2.needsPutAway.length, " put away for now"), showAway ? shape2.needsPutAway.map((need) => /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-fy-away-card", key: need.id }, /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-kind" }, need.kind_label || KIND_LABEL[need.kind] || "Waiting"), /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-away-title" }, need.title || need.say), /* @__PURE__ */ import_react15.default.createElement("button", { type: "button", className: "hx-fy-link", onClick: () => runOp({ op: "bring_back_item", id: need.id }) }, "Bring back"))) : null) : null) : null), /* @__PURE__ */ import_react15.default.createElement("section", { className: "hx-fy-sec", "aria-label": "Updates" }, /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-fy-sec-head" }, /* @__PURE__ */ import_react15.default.createElement("button", { type: "button", className: "hx-fy-fold", "aria-expanded": folds.updates, onClick: () => toggleFold("updates") }, /* @__PURE__ */ import_react15.default.createElement("span", { className: `hx-fy-chev${folds.updates ? " is-open" : ""}` }, /* @__PURE__ */ import_react15.default.createElement(Icon, { name: "chev", size: 14 })), /* @__PURE__ */ import_react15.default.createElement("span", null, "Updates"), /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-count" }, shape2.updates.length), shape2.unread ? /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-newcount" }, shape2.unread, " new") : null), shape2.updates.length && folds.updates ? /* @__PURE__ */ import_react15.default.createElement("button", { type: "button", className: "hx-fy-link hx-fy-clear", onClick: () => runOp({ op: "clear_updates" }) }, "Clear all") : null), folds.updates ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-fy-list" }, shape2.updates.length ? shape2.updates.map((update) => {
    const path = goPath(update.go);
    return /* @__PURE__ */ import_react15.default.createElement("div", { className: `hx-fy-update${update.read === true ? "" : " is-unread"}`, key: update.id }, /* @__PURE__ */ import_react15.default.createElement("span", { className: `hx-fy-dot${update.read === true ? " is-read" : ""}`, "aria-hidden": "true" }), path ? /* @__PURE__ */ import_react15.default.createElement("button", { type: "button", className: "hx-fy-update-main", onClick: () => openGo(update) }, /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-update-text" }, update.text), /* @__PURE__ */ import_react15.default.createElement("time", { className: "hx-fy-time" }, update.when ?? "")) : /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-update-main" }, /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-fy-update-text" }, update.text), /* @__PURE__ */ import_react15.default.createElement("time", { className: "hx-fy-time" }, update.when ?? "")), /* @__PURE__ */ import_react15.default.createElement(
      "button",
      {
        type: "button",
        className: "hx-fy-x",
        "aria-label": "Dismiss",
        title: "Dismiss",
        onClick: () => runOp({ op: "dismiss_update", id: update.id })
      },
      "\xD7"
    ));
  }) : /* @__PURE__ */ import_react15.default.createElement("p", { className: "hx-fy-empty" }, "No updates yet.")) : null)))) : null) : null;
  return /* @__PURE__ */ import_react15.default.createElement(import_react15.default.Fragment, null, button, layer ? Portal ? /* @__PURE__ */ import_react15.default.createElement(Portal, { onKeyDownCapture }, layer) : /* @__PURE__ */ import_react15.default.createElement("div", { onKeyDownCapture }, layer) : null);
}
function ProfileLabel() {
  const label = typeof globalThis.__HAX_PROFILE_LABEL__?.label === "string" ? globalThis.__HAX_PROFILE_LABEL__.label.trim() : "";
  if (!label) return null;
  return /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-top-label" }, label);
}
var CONVO_LABEL_SHEEN = {
  background: [
    "linear-gradient(180deg,",
    "color-mix(in srgb, #ffffff 12%, var(--dsw-alias-bg-layer-2)) 0%,",
    "var(--dsw-alias-bg-layer-2) 55%,",
    "color-mix(in srgb, #000000 10%, var(--dsw-alias-bg-layer-2)) 100%)"
  ].join(" "),
  boxShadow: "inset 0 1px 0 color-mix(in srgb, #ffffff 22%, transparent), inset 0 -1px 0 color-mix(in srgb, #000000 12%, transparent)"
};
var CONVO_LABEL_STYLE = {
  alignItems: "center",
  background: CONVO_LABEL_SHEEN.background,
  border: "0.5px solid var(--dsw-alias-border-l1)",
  boxShadow: CONVO_LABEL_SHEEN.boxShadow,
  borderRadius: 999,
  color: "var(--dsw-alias-label-secondary)",
  display: "inline-flex",
  flex: "none",
  fontSize: 11,
  fontWeight: 500,
  height: 20,
  letterSpacing: "0.04em",
  lineHeight: "20px",
  padding: "0 8px",
  pointerEvents: "none",
  whiteSpace: "nowrap"
};
function ConvoProfileLabel() {
  const label = typeof globalThis.__HAX_PROFILE_LABEL__?.label === "string" ? globalThis.__HAX_PROFILE_LABEL__.label.trim() : "";
  if (!label) return null;
  return /* @__PURE__ */ import_react15.default.createElement("span", { "data-hax-profile-label": label, style: CONVO_LABEL_STYLE }, label);
}
var CONVO_CSS = `
.hx-convo-head, .hx-fy-layer {
  --blue: #1c9ce5;
  --blue-text: #0b6ea8;
  --line: var(--dsw-alias-border-l1);
  --paper: var(--dsw-alias-bg-layer-1);
  --ink: var(--dsw-alias-label-primary);
  --ink-2: var(--dsw-alias-label-secondary);
  --ink-3: var(--dsw-alias-label-tertiary);
  --sunk: var(--dsw-alias-interactive-bg-hover);
  --shadow: 0 1px 2px rgba(0, 0, 0, .18), 0 8px 24px rgba(0, 0, 0, .28);
  --font: var(--dsw-font-family, "Public Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);
}
.hx-convo-head[data-theme='dark'], .hx-fy-layer[data-theme='dark'] { --blue-text: #6cc0f0; }
`;
function ConversationForYou({ select, useTheme, useDocumentPortal, useDocumentViewport }) {
  const theme = schemeOf(useTheme);
  const { skin } = useLook();
  return /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-convo-head", "data-theme": theme, "data-skin": skin }, /* @__PURE__ */ import_react15.default.createElement("style", null, import_places3.default + CONVO_CSS + import_run.default), /* @__PURE__ */ import_react15.default.createElement(ConvoProfileLabel, null), /* @__PURE__ */ import_react15.default.createElement(ForYou, { select, theme, skin, useDocumentPortal, useDocumentViewport }));
}
function Follow({ place, select }) {
  const loc = useLocation();
  const nav = useNavigate();
  (0, import_react15.useEffect)(() => {
    const owner = ownerOf(loc.pathname);
    if (owner === place.id) {
      placePaths.moved(place.id, loc.pathname);
      return;
    }
    go(loc.pathname, select);
    nav(-1);
  }, [loc.pathname]);
  return null;
}
var usePlacePath = (id) => (0, import_react15.useSyncExternalStore)(placePaths.subscribe, () => `${placePaths.version(id)}|${placePaths.get(id)}`);
function PlaceSubnav({ place, select }) {
  const links = placeSubnav(place.id);
  if (!links.length) return null;
  return /* @__PURE__ */ import_react15.default.createElement("nav", { className: "hx-place-subnav", "aria-label": "In this place" }, links.map((link) => /* @__PURE__ */ import_react15.default.createElement(
    "button",
    {
      key: link.id,
      type: "button",
      className: link.active ? "on" : "",
      "aria-current": link.active ? "page" : void 0,
      onClick: () => go(link.path, select)
    },
    link.label
  )));
}
function PlacePanel({ place, useTheme, select, setScheme, useDocumentPortal, useDocumentViewport }) {
  const { data, error } = useApp();
  (0, import_react15.useEffect)(() => {
    appStore.ensure().catch(() => {
    });
  }, []);
  const key = usePlacePath(place.id);
  const path = key.slice(key.indexOf("|") + 1);
  const theme = schemeOf(useTheme);
  const { skin, motion: motion8 } = useLook();
  const youLook = { theme, setTheme: (t) => setScheme?.(t), skin, setSkin: lookStore.setSkin, motionPref: motion8, setMotionPref: lookStore.setMotion, onRefresh: () => appStore.reload(), onClose: () => select?.(null) };
  return /* @__PURE__ */ import_react15.default.createElement(PlaceFrame, { place, useTheme, select, extra: /* @__PURE__ */ import_react15.default.createElement(PlaceSubnav, { place, select }), useDocumentPortal, useDocumentViewport }, !data && error ? /* @__PURE__ */ import_react15.default.createElement("p", { className: "hx-place-note", role: "alert" }, error) : null, !data && !error ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-loading" }, /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-pulse" }), /* @__PURE__ */ import_react15.default.createElement("span", null, "Reading your search\u2026")) : null, data ? /* @__PURE__ */ import_react15.default.createElement(MemoryRouter, { key, initialEntries: [path] }, /* @__PURE__ */ import_react15.default.createElement(Follow, { place, select }), /* @__PURE__ */ import_react15.default.createElement(Routes, null, /* @__PURE__ */ import_react15.default.createElement(Route, { path: "/roles", element: /* @__PURE__ */ import_react15.default.createElement(JobsPage, { select }) }), /* @__PURE__ */ import_react15.default.createElement(Route, { path: "/roles/:tab", element: /* @__PURE__ */ import_react15.default.createElement(JobsPage, { select }) }), /* @__PURE__ */ import_react15.default.createElement(Route, { path: "/t/:id", element: /* @__PURE__ */ import_react15.default.createElement(JobPage, { select }) }), /* @__PURE__ */ import_react15.default.createElement(Route, { path: "/list/:id", element: /* @__PURE__ */ import_react15.default.createElement(ListPage, null) }), /* @__PURE__ */ import_react15.default.createElement(Route, { path: "/paths", element: /* @__PURE__ */ import_react15.default.createElement(PathsPage, null) }), /* @__PURE__ */ import_react15.default.createElement(Route, { path: "/line/:id", element: /* @__PURE__ */ import_react15.default.createElement(LinePage, null) }), /* @__PURE__ */ import_react15.default.createElement(Route, { path: "/people", element: /* @__PURE__ */ import_react15.default.createElement(PeoplePage, null) }), /* @__PURE__ */ import_react15.default.createElement(Route, { path: "/p/:id", element: /* @__PURE__ */ import_react15.default.createElement(PersonPage, null) }), /* @__PURE__ */ import_react15.default.createElement(Route, { path: "/you", element: /* @__PURE__ */ import_react15.default.createElement(YouPage, { ...youLook }) }), /* @__PURE__ */ import_react15.default.createElement(Route, { path: "/you/:section", element: /* @__PURE__ */ import_react15.default.createElement(YouPage, { ...youLook }) }), /* @__PURE__ */ import_react15.default.createElement(Route, { path: "/looks", element: /* @__PURE__ */ import_react15.default.createElement(NotYet, { place: "looks" }) }), /* @__PURE__ */ import_react15.default.createElement(Route, { path: "/work", element: /* @__PURE__ */ import_react15.default.createElement(NotYet, { place: "work" }) }), /* @__PURE__ */ import_react15.default.createElement(Route, { path: "/brief", element: /* @__PURE__ */ import_react15.default.createElement(BriefPage, { brief: data.brief }) }), /* @__PURE__ */ import_react15.default.createElement(Route, { path: "*", element: null }))) : null);
}
var NOT_YET = {
  looks: "Hax keeps no record of where it looks yet, so there is nothing true to show here. It comes with the sources read.",
  work: "Hax keeps no record of its runs yet, so there is nothing true to show here. It comes with the work read."
};
function NotYet({ place }) {
  return /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-list" }, /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-list-head" }, /* @__PURE__ */ import_react15.default.createElement("h1", null, placeById(place)?.label)), /* @__PURE__ */ import_react15.default.createElement("p", { className: "hx-place-note" }, NOT_YET[place]));
}
function PathsPage() {
  const nav = useNavigate();
  return /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-list" }, /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-list-head" }, /* @__PURE__ */ import_react15.default.createElement("h1", null, "Paths"), /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-side-count" }, lines.length)), lines.length ? lines.map((l) => /* @__PURE__ */ import_react15.default.createElement("button", { key: l.id, className: "hx-list-main hx-list-row", onClick: () => nav(`/line/${l.id}`) }, /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-tile" }, String(l.name ?? l.id)[0]), /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-side-text" }, /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-side-line ellipsis" }, l.name), /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-side-sub ellipsis" }, (l.covers ?? []).slice(0, 4).join(", "))), /* @__PURE__ */ import_react15.default.createElement("span", { className: "hx-side-meta" }, l.roles?.length ?? 0))) : /* @__PURE__ */ import_react15.default.createElement("p", { className: "hx-place-note" }, "No paths in your pack yet."));
}
function BriefPage({ brief }) {
  const questions = (brief?.questions ?? []).filter((q) => q?.text);
  const roles2 = brief?.roles ?? {};
  const rows = [["Roles Hax has read", roles2.total], ["With employers, waiting", roles2.waiting], ["Replied", roles2.replied], ["Ready for your go-ahead", roles2.to_send], ["Kept for later", roles2.saved]].filter(([, n]) => typeof n === "number");
  return /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-list" }, /* @__PURE__ */ import_react15.default.createElement("div", { className: "hx-list-head" }, /* @__PURE__ */ import_react15.default.createElement("h1", null, "Your brief")), rows.length ? /* @__PURE__ */ import_react15.default.createElement("dl", { className: "hx-brief-counts" }, rows.map(([k, n]) => /* @__PURE__ */ import_react15.default.createElement("div", { key: k }, /* @__PURE__ */ import_react15.default.createElement("dt", null, k), /* @__PURE__ */ import_react15.default.createElement("dd", null, n)))) : null, /* @__PURE__ */ import_react15.default.createElement("h2", { className: "hx-place-sub" }, "What Hax still needs to know"), questions.length ? /* @__PURE__ */ import_react15.default.createElement("ul", { className: "hx-brief-qs" }, questions.map((q, i) => /* @__PURE__ */ import_react15.default.createElement("li", { key: `${q.app_id}-${i}` }, q.text))) : /* @__PURE__ */ import_react15.default.createElement("p", { className: "hx-place-note" }, "Nothing right now."), /* @__PURE__ */ import_react15.default.createElement("p", { className: "hx-place-note" }, "What Hax does on its own, and the rules you have set, come here next."));
}

// app/AppRoot.jsx
function AppRoot({ useSessions, useWorkspaces, useSessionStatus, useTheme, useDocumentPortal, useDocumentViewport, SessionProvider, renderSlot, retain, create, openMain, workspace, selectPanel }) {
  const list = useSessions ? useSessions((s) => s) : null;
  const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null;
  const statuses = useSessionStatus ? useSessionStatus((s) => s) : null;
  const rows = (0, import_react16.useMemo)(() => chatRows({ list, workspaces, statuses, workspace }), [list, workspaces, statuses, workspace]);
  const ws = appWorkspace(workspaces?.items, workspace);
  const [current, setCurrent] = (0, import_react16.useState)(null);
  const [ref, setRef] = (0, import_react16.useState)(null);
  const creating = (0, import_react16.useRef)(false);
  const ready = Boolean(ws?.workspaceId);
  const main = (0, import_react16.useMemo)(() => mainViewSession(list, ws), [list, ws]);
  const blank = (0, import_react16.useMemo)(() => {
    const ids = ws?.sessionIds ?? [];
    for (const id of ids) if (list?.byId?.[id]?.blank) return id;
    return ids.find((id) => list?.byId?.[id]) ?? null;
  }, [list, ws]);
  const reveals = (0, import_react16.useSyncExternalStore)(homeSession.subscribe, homeSession.get);
  const told = (0, import_react16.useRef)(null);
  const alive = (id) => Boolean(id && list?.byId?.[id] && !(workspaces?.archivedSessionIds ?? []).includes(id));
  (0, import_react16.useEffect)(() => {
    if (!ready) return;
    const next = homeSession.follow(main);
    if (next) {
      told.current = next;
      if (current !== next) setCurrent(next);
      return;
    }
    if (alive(current)) return;
    const kept = homeSession.chosen();
    if (!current && alive(kept)) {
      setCurrent(kept);
      return;
    }
    if (rows.length) {
      setCurrent(rows[0].id);
      return;
    }
    if (current || creating.current || list?.phase !== "ready") return;
    if (blank) {
      setCurrent(blank);
      return;
    }
    creating.current = true;
    Promise.resolve(create?.(ws.workspaceId)).then((id) => {
      if (id) setCurrent(id);
    }).catch((e) => console.warn("haxjobs: could not start a chat", e)).finally(() => {
      creating.current = false;
    });
  }, [current, ready, rows, ws, create, list, workspaces, main, reveals]);
  (0, import_react16.useEffect)(() => {
    if (current) homeSession.choose(current);
  }, [current]);
  (0, import_react16.useEffect)(() => {
    if (!ready || !current || told.current === current || !list?.byId?.[current]) return;
    told.current = current;
    if (current === main) return;
    const showingRoute = placePaths.get("search") !== placeById("search")?.home;
    if (showingRoute) return;
    try {
      openMain?.(current);
    } catch (e) {
      console.warn("haxjobs: could not make the chat the main view", e);
    }
  }, [ready, current, list]);
  const heldRef = (0, import_react16.useRef)(null);
  (0, import_react16.useEffect)(() => {
    if (!current || !retain) return;
    let held = null;
    try {
      held = retain(current);
    } catch (e) {
      console.warn("haxjobs: could not retain the chat", e);
      return;
    }
    const before = heldRef.current;
    heldRef.current = held;
    setRef(held);
    if (before && before !== held) setTimeout(() => before.release?.(), 0);
  }, [current, retain]);
  (0, import_react16.useEffect)(() => () => {
    heldRef.current?.release?.();
  }, []);
  const newChat = async () => {
    if (!ready) return;
    try {
      const id = await create?.(ws.workspaceId);
      if (id) setCurrent(id);
    } catch (e) {
      console.warn("haxjobs: could not start a new chat", e);
    }
  };
  const selectChat = (id) => {
    if (id) setCurrent(id);
  };
  if (!ref) return /* @__PURE__ */ import_react16.default.createElement(PlaceFrame, { place: placeById("search"), useTheme, select: selectPanel, useDocumentPortal, useDocumentViewport }, /* @__PURE__ */ import_react16.default.createElement("div", { className: "hx-loading" }, /* @__PURE__ */ import_react16.default.createElement("span", { className: "hx-pulse" }), /* @__PURE__ */ import_react16.default.createElement("span", null, "Opening your search\u2026")));
  return /* @__PURE__ */ import_react16.default.createElement(SessionProvider, { session: ref }, renderSlot("haxjobs.app", { currentId: current, onSelect: selectChat, onNew: newChat, workspace, renderSlot, selectPanel, useDocumentPortal, useDocumentViewport }));
}

// app/HaxApp.jsx
var import_react19 = __toESM(require("react"), 1);

// app/Welcome.jsx
var import_react17 = __toESM(require("react"), 1);
var import_framer_motion8 = require("framer-motion");
var ease2 = [0.2, 0.7, 0.2, 1];
var FIRST_KEY = "haxjobs.setup.first.v1";
var answersOf = (view) => Object.fromEntries(Object.entries(view?.answers ?? {}).map(([k, v]) => [k, v && typeof v === "object" && "value" in v ? v.value : v]));
function Welcome({ view, onAnswer, onFinish, onSkip, busy, error, theme = "dark", onUpload, onStartRead, mail: mail2 = null, onMailConnect }) {
  const flow = view && view.flow || {};
  const panels = flow.questions ?? [];
  const PATHS = (flow.paths ?? []).map((p) => ({ id: p.id, title: p.title, note: p.note, first: p.first ?? [], qs: p.questions ?? [] }));
  const WANT = (flow.lines ?? []).map((l) => ({ id: l.id, name: l.name, kind: l.kind }));
  const [a, setA] = (0, import_react17.useState)(() => answersOf(view));
  const [step, setStep] = (0, import_react17.useState)(0);
  const [dir, setDir] = (0, import_react17.useState)(1);
  const [emailDone, setEmailDone] = (0, import_react17.useState)(false);
  const emailFinished = emailDone || mailConnected(mail2);
  const path = PATHS.find((p) => p.id === a.path);
  const screens = (0, import_react17.useMemo)(() => setupScreens(path, a), [path, a]);
  const at = Math.min(step, screens.length - 1);
  const s = screens[at];
  const pct = Math.round(at / (screens.length - 1) * 100);
  const markState = busy ? "working" : "idle";
  (0, import_react17.useEffect)(() => {
    if (view?.next === "hello" && !(view?.answers && Object.keys(view.answers).length)) {
      try {
        globalThis.localStorage?.removeItem(FIRST_KEY);
      } catch {
      }
    }
  }, [view?.next]);
  const booted = import_react17.default.useRef(false);
  (0, import_react17.useEffect)(() => {
    const fromView = answersOf(view);
    const chosen = PATHS.find((p) => p.id === fromView.path);
    const list = setupScreens(chosen, fromView);
    const next = view?.next ? list.indexOf(view.next) : -1;
    if (view?.next === "may" && !mailConnected(mail2)) setStep(list.indexOf("email"));
    else if (next >= 0) setStep(next);
    setA((x) => ({ ...fromView, ...!fromView.want && x.want?.length ? { want: x.want } : {}, ...x.name ? { name: x.name } : {} }));
    booted.current = true;
  }, [view?.next, view?.at]);
  const go2 = (d = 1) => {
    setDir(d);
    setStep((n) => Math.max(0, Math.min(screens.length - 1, n + d)));
  };
  const leaveEmail = () => {
    setEmailDone(true);
    go2(1);
  };
  const screenFor = (next) => setupTarget(screens, next, emailFinished);
  const set2 = (k, v) => setA((x) => ({ ...x, [k]: v }));
  const save = async (key, value) => {
    set2(key, value);
    if (key === "path") {
      const ids = (PATHS.find((p) => p.id === value)?.first ?? []).filter((id) => WANT.some((w) => w.id === id));
      set2("want", ids);
      if (ids.length) await onAnswer("want", ids);
    }
    const next = await onAnswer(key, value);
    if (next) {
      const to = screenFor(next);
      if (to >= 0) {
        setDir(1);
        setStep(to);
      }
    }
  };
  const saveOnly = async (key, value) => {
    set2(key, value);
    return onAnswer(key, value);
  };
  const finishMay = async () => {
    try {
      await save("may", true);
      await onFinish?.();
    } catch {
    }
  };
  const saveMany = async (pairs) => {
    let next = null;
    for (const [key, value] of pairs) {
      if (value === void 0 || value === "") continue;
      set2(key, value);
      next = await onAnswer(key, value);
    }
    if (next) {
      const to = screenFor(next);
      if (to >= 0) {
        setDir(1);
        setStep(to);
      }
    }
  };
  const edit = (id) => {
    const to = screens.indexOf(id);
    if (to >= 0) {
      setDir(-1);
      setStep(to);
    }
  };
  const toggleWant = (id) => setA((x) => ({ ...x, want: x.want?.includes(id) ? x.want.filter((v) => v !== id) : [...x.want ?? [], id] }));
  return /* @__PURE__ */ import_react17.default.createElement("div", { className: "ob2", "data-theme": theme }, /* @__PURE__ */ import_react17.default.createElement("div", { className: "ob2-bar" }, /* @__PURE__ */ import_react17.default.createElement(import_framer_motion8.motion.span, { animate: { width: `${pct}%` }, transition: { duration: 0.4, ease: ease2 } })), /* @__PURE__ */ import_react17.default.createElement("header", { className: "ob2-top" }, at > 0 ? /* @__PURE__ */ import_react17.default.createElement("button", { className: "hx-icon-btn", onClick: () => go2(-1), "aria-label": "Back" }, /* @__PURE__ */ import_react17.default.createElement(Icon, { name: "back" })) : /* @__PURE__ */ import_react17.default.createElement("span", { style: { width: 32 } }), /* @__PURE__ */ import_react17.default.createElement("span", { className: "grow" }), /* @__PURE__ */ import_react17.default.createElement("button", { className: "ob2-skip", onClick: () => onSkip?.() }, "Finish later")), /* @__PURE__ */ import_react17.default.createElement("div", { className: "ob2-stage" }, /* @__PURE__ */ import_react17.default.createElement(import_framer_motion8.motion.div, { className: "ob2-mark", layout: true }, /* @__PURE__ */ import_react17.default.createElement(HaxMark, { key: markState, size: s === "hello" ? 72 : 40, state: markState })), /* @__PURE__ */ import_react17.default.createElement(import_framer_motion8.AnimatePresence, { mode: "wait", custom: dir }, /* @__PURE__ */ import_react17.default.createElement(
    import_framer_motion8.motion.div,
    {
      key: s,
      className: "ob2-card",
      custom: dir,
      initial: { opacity: 0, x: 40 * dir },
      animate: { opacity: 1, x: 0 },
      exit: { opacity: 0, x: -40 * dir },
      transition: { duration: 0.24, ease: ease2 }
    },
    /* @__PURE__ */ import_react17.default.createElement(Screen, { s, a, set: set2, save, saveOnly, saveMany, toggleWant, path, next: () => go2(1), edit, view, flow, panels, paths: PATHS, want: WANT, onFinish: finishMay, onSkip, onUpload, onStartRead, busy, error, mail: mail2, onMailConnect, onEmailLeave: leaveEmail, onEmailConnected: () => setEmailDone(true) })
  ))));
}
function Choice({ options, value, onPick, big }) {
  return /* @__PURE__ */ import_react17.default.createElement("div", { className: big ? "ob2-cards" : "ob2-chips" }, (options ?? []).map((o) => {
    const label = typeof o === "string" ? o : o.title ?? o.name;
    const id = typeof o === "string" ? o : o.id;
    return /* @__PURE__ */ import_react17.default.createElement(import_framer_motion8.motion.button, { key: id, whileTap: { scale: 0.97 }, whileHover: big ? { y: -2 } : {}, className: `${big ? "ob2-pick" : "ob2-chip"} ${value === id ? "on" : ""}`, onClick: () => onPick(id) }, /* @__PURE__ */ import_react17.default.createElement("span", null, label), big && o.note && /* @__PURE__ */ import_react17.default.createElement("small", null, o.note));
  }));
}
function Next({ onClick, disabled, children = "Next" }) {
  return /* @__PURE__ */ import_react17.default.createElement(import_framer_motion8.motion.button, { whileTap: { scale: 0.97 }, className: "ob2-next", disabled, onClick }, children);
}
var optionName = (q, v) => (q?.options ?? []).find((o) => (typeof o === "string" ? o : o.id) === v)?.name ?? (typeof v === "string" ? v : "");
function Done({ a, set: set2, save, saveOnly, saveMany, next, onUpload, onStartRead }) {
  const [mode, setMode] = (0, import_react17.useState)(a.cv && a.cv !== "later" ? "reading" : a.linkedin ? "reading" : a.last_role ? "beginner" : "choose");
  const [link, setLink] = (0, import_react17.useState)(a.linkedin ?? "");
  const [job, setJob] = (0, import_react17.useState)(a.last_role ?? "");
  const [did, setDid] = (0, import_react17.useState)(a.did_what ?? "");
  const [proud, setProud] = (0, import_react17.useState)(a.proud_of ?? "");
  const [busy, setBusy] = (0, import_react17.useState)(false);
  const [error, setError] = (0, import_react17.useState)(null);
  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const stored = await onUpload(file);
      await saveOnly("cv", stored);
      await onStartRead?.("onboard_read");
      setMode("reading");
    } catch (e) {
      setError(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  };
  const useLink = async () => {
    if (!/linkedin\.com\//i.test(link)) {
      setError("Paste your LinkedIn link, like linkedin.com/in/your-name.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveOnly("linkedin", link);
      await onStartRead?.("onboard_linkedin");
      setMode("reading");
    } catch (e) {
      setError(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  };
  const beginner = async () => {
    if (!job.trim()) {
      setError("Your last job, school or project is the one thing Hax needs.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveMany([["last_role", job], ["did_what", did], ["proud_of", proud]]);
      next();
    } catch (e) {
      setError(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  };
  return /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("h1", null, "What have you done so far?"), /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-why" }, "A CV or LinkedIn is quickest. I read it and carry on; you can also answer three questions."), mode === "choose" && /* @__PURE__ */ import_react17.default.createElement("div", { className: "ob2-cards" }, /* @__PURE__ */ import_react17.default.createElement("label", { className: "ob2-pick", style: { cursor: "pointer" } }, /* @__PURE__ */ import_react17.default.createElement("span", null, "Upload my CV"), /* @__PURE__ */ import_react17.default.createElement("small", null, "PDF, Word or text"), /* @__PURE__ */ import_react17.default.createElement("input", { type: "file", accept: ".pdf,.doc,.docx,.txt,.md,application/pdf", style: { display: "none" }, onChange: (e) => upload(e.target.files?.[0]) })), /* @__PURE__ */ import_react17.default.createElement(import_framer_motion8.motion.button, { whileHover: { y: -2 }, whileTap: { scale: 0.97 }, className: "ob2-pick", onClick: () => setMode("linkedin") }, /* @__PURE__ */ import_react17.default.createElement("span", null, "Use my LinkedIn"), /* @__PURE__ */ import_react17.default.createElement("small", null, "Paste the link")), /* @__PURE__ */ import_react17.default.createElement(import_framer_motion8.motion.button, { whileHover: { y: -2 }, whileTap: { scale: 0.97 }, className: "ob2-pick", onClick: () => setMode("beginner") }, /* @__PURE__ */ import_react17.default.createElement("span", null, "I don't have one"), /* @__PURE__ */ import_react17.default.createElement("small", null, "Three quick questions instead"))), mode === "linkedin" && /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("input", { className: "ob2-input", placeholder: "https://www.linkedin.com/in/your-name", value: link, onChange: (e) => setLink(e.target.value), autoFocus: true }), /* @__PURE__ */ import_react17.default.createElement("div", { className: "row", style: { gap: 8 } }, /* @__PURE__ */ import_react17.default.createElement(Next, { onClick: useLink, disabled: busy || !link.trim() }, busy ? "Saving\u2026" : "Read it"), /* @__PURE__ */ import_react17.default.createElement("button", { className: "ob2-skip", onClick: () => setMode("choose") }, "Back"))), mode === "beginner" && /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("input", { className: "ob2-input", placeholder: "Your last job, school or project", value: job, onChange: (e) => setJob(e.target.value), autoFocus: true }), /* @__PURE__ */ import_react17.default.createElement("input", { className: "ob2-input", placeholder: "What did you do there?", value: did, onChange: (e) => setDid(e.target.value) }), /* @__PURE__ */ import_react17.default.createElement("input", { className: "ob2-input", placeholder: "Anything you're proud of? (optional)", value: proud, onChange: (e) => setProud(e.target.value) }), /* @__PURE__ */ import_react17.default.createElement(Next, { onClick: beginner, disabled: busy || !job.trim() }, busy ? "Saving\u2026" : "Next")), mode === "reading" && /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-read" }, /* @__PURE__ */ import_react17.default.createElement(Icon, { name: "check", size: 16 }), " ", a.linkedin ? "I have your LinkedIn" : "I have your CV", ". Hax is reading it now."), /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-why" }, "You can carry on; what I find goes into your record as it reads."), /* @__PURE__ */ import_react17.default.createElement(Next, { onClick: next }, "Next")), error ? /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-why", role: "alert" }, error) : null);
}
function EmailStep({ mail: mail2, onConnect, onLeave, onConnected }) {
  const connected = mailConnected(mail2);
  const pending2 = !connected && mail2?.gmail_client_ready === false;
  const [state2, setState] = (0, import_react17.useState)(connected ? "connected" : pending2 ? "pending" : "idle");
  const [busy, setBusy] = (0, import_react17.useState)(false);
  (0, import_react17.useEffect)(() => {
    if (connected) setState("connected");
    else if (mail2?.gmail_client_ready === false && state2 !== "working" && state2 !== "error") setState("pending");
  }, [connected, mail2?.gmail_client_ready]);
  const connect = async () => {
    if (busy || !onConnect) return;
    setBusy(true);
    setState("working");
    try {
      await onConnect();
      setState("connected");
      onConnected?.();
    } catch (e) {
      const said = String(e?.message ?? e ?? "");
      if (/client|config|not ready|not set up|gmail-client/i.test(said)) setState("pending");
      else setState("error");
    } finally {
      setBusy(false);
    }
  };
  if (state2 === "connected") return /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("h1", null, "Connect your email"), /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-read" }, /* @__PURE__ */ import_react17.default.createElement(Icon, { name: "check", size: 16 }), " Your email is connected. Hax will read new mail and tell you when something needs you."), /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-why" }, "You can change this later in You, under Notifications."), /* @__PURE__ */ import_react17.default.createElement(Next, { onClick: onLeave }, "Next"));
  if (state2 === "pending") return /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("h1", null, "Connect your email"), /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-lead" }, "Hax can read replies from employers and job alerts from your inbox, and tell you when something needs you."), /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-why" }, "Email setup is not ready on this computer yet. You can carry on and connect later in You, under Notifications."), /* @__PURE__ */ import_react17.default.createElement(Next, { onClick: onLeave }, "Continue"));
  return /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("h1", null, "Connect your email"), /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-lead" }, "Hax can read replies from employers and job alerts from your inbox, and tell you when something needs you."), /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-why" }, "Your email stays yours: Hax never replies to an employer, never deletes and never marks mail as read. You can also connect later in You, under Notifications."), state2 === "working" ? /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-why" }, "Finish signing in with Google in the browser tab that opened. This can take a minute.") : null, state2 === "error" ? /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-why", role: "alert" }, "That did not finish. You can try again now, or connect later in You, under Notifications.") : null, /* @__PURE__ */ import_react17.default.createElement("div", { className: "row", style: { gap: 8, flexWrap: "wrap" } }, /* @__PURE__ */ import_react17.default.createElement(Next, { onClick: connect, disabled: busy }, busy ? "Waiting for Google\u2026" : state2 === "error" ? "Try again" : "Connect with Google"), /* @__PURE__ */ import_react17.default.createElement("button", { className: "ob2-skip", onClick: onLeave, disabled: busy }, "Not now")));
}
function Screen({ s, a, set: set2, save, saveOnly, saveMany, toggleWant, path, next, edit, view, flow, panels, paths: paths2, want, onDeck, onFinish, onSkip, onUpload, onStartRead, busy, error, mail: mail2, onMailConnect, onEmailLeave, onEmailConnected }) {
  const copy = flow.copy || {};
  const pickThen = (k) => (v) => {
    set2(k, v);
    setTimeout(() => save(k, v), 220);
  };
  if (s === "hello") return /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("h1", null, copy.hello?.title ?? "Hi, I'm Hax."), /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-lead" }, copy.hello?.lead ?? "I find jobs that fit you, check them, and get them ready to send. A few questions, then I start your search."), /* @__PURE__ */ import_react17.default.createElement(Next, { onClick: next }, copy.hello?.cta ?? "Let's start"));
  if (s === "path") return /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("h1", null, copy.path?.title ?? "Which sounds most like you right now?"), /* @__PURE__ */ import_react17.default.createElement(Choice, { big: true, options: paths2, value: a.path, onPick: pickThen("path") }), error ? /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-why", role: "alert" }, error) : null);
  if (s === "name") return /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("h1", null, copy.name?.title ?? "What should I call you?"), /* @__PURE__ */ import_react17.default.createElement("input", { className: "ob2-input", placeholder: panels.find((q2) => q2.key === "name")?.placeholder ?? "First name", value: a.name ?? "", onChange: (e) => set2("name", e.target.value), autoFocus: true }), /* @__PURE__ */ import_react17.default.createElement("input", { className: "ob2-input", placeholder: panels.find((q2) => q2.key === "email")?.placeholder ?? "Email", value: a.email ?? "", onChange: (e) => set2("email", e.target.value) }), /* @__PURE__ */ import_react17.default.createElement(Next, { onClick: () => saveMany([["name", a.name], ["email", a.email]]), disabled: !a.name }, "Next"));
  if (s === "where") return /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("h1", null, "Where are you, ", a.name || "there", "?"), /* @__PURE__ */ import_react17.default.createElement("input", { className: "ob2-input", placeholder: panels.find((q2) => q2.key === "place")?.placeholder ?? "Town or postcode area, like Barking", value: a.place ?? "", onChange: (e) => set2("place", e.target.value), autoFocus: true }), /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-q" }, "How far will you travel?"), /* @__PURE__ */ import_react17.default.createElement(Choice, { options: panels.find((q2) => q2.key === "travel")?.options ?? [], value: a.travel, onPick: (v) => set2("travel", v) }), /* @__PURE__ */ import_react17.default.createElement(Next, { onClick: () => saveMany([["place", a.place], ["travel", a.travel]]), disabled: !a.place }, "Next"));
  if (s === "rtw") {
    const q2 = panels.find((x) => x.key === "rtw");
    return /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("h1", null, q2?.question ?? "Can you work in the UK without sponsorship?"), /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-why" }, q2?.why ?? "I ask because employers can only take some people on. It decides which roles I show you."), /* @__PURE__ */ import_react17.default.createElement(Choice, { big: true, options: (q2?.options ?? []).map((o) => ({ id: o.id, title: o.name })), value: a.rtw, onPick: pickThen("rtw") }));
  }
  const q = (path?.qs ?? []).find((x) => x.key === s);
  if (q) {
    if (!q.options || !q.options.length) return /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-kicker" }, path.title), /* @__PURE__ */ import_react17.default.createElement("h1", null, q.question), /* @__PURE__ */ import_react17.default.createElement("input", { className: "ob2-input", placeholder: q.placeholder ?? "YYYY-MM-DD", value: a[q.key] ?? "", onChange: (e) => set2(q.key, e.target.value), autoFocus: true }), /* @__PURE__ */ import_react17.default.createElement(Next, { onClick: () => save(q.key, a[q.key]), disabled: !a[q.key] }, "Next"));
    return /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-kicker" }, path.title), /* @__PURE__ */ import_react17.default.createElement("h1", null, q.question), /* @__PURE__ */ import_react17.default.createElement(Choice, { options: q.options, value: a[q.key], onPick: pickThen(q.key) }));
  }
  if (s === "done") return /* @__PURE__ */ import_react17.default.createElement(Done, { a, set: set2, save, saveOnly, saveMany, next, onUpload, onStartRead });
  if (s === "want") {
    const toggle = toggleWant;
    return /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("h1", null, copy.want?.title ?? "What kind of work should I look for?"), /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-why" }, copy.want?.why ?? "Pick any. I've marked the ones your answers point to."), /* @__PURE__ */ import_react17.default.createElement("div", { className: "ob2-chips wrap" }, want.map((w) => /* @__PURE__ */ import_react17.default.createElement(import_framer_motion8.motion.button, { key: w.id, layout: true, whileTap: { scale: 0.96 }, className: `ob2-chip ${a.want?.includes(w.id) ? "on" : ""}`, onClick: () => toggle(w.id) }, a.want?.includes(w.id) && /* @__PURE__ */ import_react17.default.createElement(Icon, { name: "check", size: 14 }), w.name)), /* @__PURE__ */ import_react17.default.createElement("button", { className: "ob2-chip ghost", onClick: () => set2("want", (path?.first ?? []).filter((id) => want.some((w) => w.id === id))) }, "Help me decide")), /* @__PURE__ */ import_react17.default.createElement(Next, { onClick: () => save("want", a.want), disabled: !a.want?.length }, "Next"));
  }
  if (s === "when") {
    const when = panels.find((x) => x.key === "when");
    const start = panels.find((x) => x.key === "start");
    return /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("h1", null, copy.when?.title ?? "When can you work?"), /* @__PURE__ */ import_react17.default.createElement(Choice, { options: when?.options ?? [], value: a.when, onPick: (v) => set2("when", v) }), /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-q" }, start?.question ?? "When could you start?"), /* @__PURE__ */ import_react17.default.createElement(Choice, { options: start?.options ?? [], value: a.start, onPick: (v) => set2("start", v) }), /* @__PURE__ */ import_react17.default.createElement(Next, { onClick: () => saveMany([["when", a.when], ["start", a.start]]), disabled: !a.when || !a.start }, "Next"));
  }
  if (s === "doors") {
    const opts = flow.doors ?? [];
    const has = a.doors ?? [];
    return /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("h1", null, copy.doors?.title ?? "Anything that opens doors?"), /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-why" }, copy.doors?.why ?? "Optional. Some jobs need one of these."), /* @__PURE__ */ import_react17.default.createElement("div", { className: "ob2-chips wrap" }, opts.map((o) => /* @__PURE__ */ import_react17.default.createElement(import_framer_motion8.motion.button, { key: o.id, whileTap: { scale: 0.96 }, className: `ob2-chip ${has.includes(o.id) ? "on" : ""}`, onClick: () => set2("doors", has.includes(o.id) ? has.filter((x) => x !== o.id) : [...has, o.id]) }, o.name))), /* @__PURE__ */ import_react17.default.createElement(Next, { onClick: () => save("doors", has) }, has.length ? "Next" : "Skip"));
  }
  if (s === "understood") {
    const chosen = paths2.find((p) => p.id === a.path);
    const wantNames = want.filter((w) => a.want?.includes(w.id)).map((w) => w.name.toLowerCase());
    const rows = [
      [chosen?.title ?? "You", "path"],
      [`In ${a.place || "your area"}, ${a.travel ? `up to ${optionName(panels.find((q2) => q2.key === "travel"), a.travel).toLowerCase()}` : "nearby"}`, "where"],
      [{ yes: "Full right to work", limits: "Right to work, with limits", no: "Needs sponsorship" }[a.rtw] ?? "Right to work", "rtw"],
      [`Looking for ${wantNames.slice(0, 3).join(", ")}${wantNames.length > 3 ? ` and ${wantNames.length - 3} more` : ""}`, "want"],
      [`${optionName(panels.find((q2) => q2.key === "when"), a.when)}, starting ${String(optionName(panels.find((q2) => q2.key === "start"), a.start) || "now").toLowerCase()}`, "when"]
    ];
    const items = (view?.model?.items ?? []).filter((x) => /^(experience|education|project|achievement|skill)\//.test(x.id));
    if (items.length) rows.push([`From what you told me: ${items.length} things in your record`, "done"]);
    return /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("h1", null, copy.understood?.title ?? "Here's what I understood."), /* @__PURE__ */ import_react17.default.createElement("div", { className: "ob2-rows" }, rows.map(([t, id], i) => /* @__PURE__ */ import_react17.default.createElement(import_framer_motion8.motion.div, { key: i, className: "ob2-row", initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, transition: { delay: i * 0.06 } }, /* @__PURE__ */ import_react17.default.createElement(Icon, { name: "check", size: 16 }), /* @__PURE__ */ import_react17.default.createElement("span", { className: "grow" }, t), /* @__PURE__ */ import_react17.default.createElement("button", { className: "st-btn", onClick: () => edit(id) }, "Edit")))), /* @__PURE__ */ import_react17.default.createElement(Next, { onClick: () => save("understood", true) }, "That's right"), error ? /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-why", role: "alert" }, error) : null);
  }
  if (s === "may") return /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement("h1", null, copy.may?.title ?? "I'll ask before I do anything."), /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-lead" }, copy.may?.lead ?? "I won't send or apply for anything without your yes. You can let me do more later, on your profile."), /* @__PURE__ */ import_react17.default.createElement("div", { className: "ob2-rows" }, ["Apply for roles", "Message people", "Chase employers"].map((t, i) => /* @__PURE__ */ import_react17.default.createElement(import_framer_motion8.motion.div, { key: t, className: "ob2-row", initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, transition: { delay: i * 0.06 } }, /* @__PURE__ */ import_react17.default.createElement("span", { className: "grow" }, t), /* @__PURE__ */ import_react17.default.createElement("span", { className: "muted" }, "Ask me first")))), /* @__PURE__ */ import_react17.default.createElement(Next, { onClick: onFinish, disabled: busy }, busy ? "Finishing\u2026" : copy.may?.cta ?? "Finish setup"), error ? /* @__PURE__ */ import_react17.default.createElement("p", { className: "ob2-why", role: "alert" }, error) : null);
  if (s === "email") return /* @__PURE__ */ import_react17.default.createElement(EmailStep, { mail: mail2, onConnect: onMailConnect, onLeave: onEmailLeave, onConnected: onEmailConnected });
  return null;
}

// app/LiveThread.jsx
var import_react18 = __toESM(require("react"), 1);

// app/thread.js
var WORDS = {
  run_code: "Ran a check",
  bash: "Ran a command",
  read: "Read a file",
  edit: "Changed a file",
  write: "Wrote a file",
  web_search: "Searched the web",
  web_fetch: "Read a page",
  job_output: "Checked a job",
  todo_write: "Listed the steps",
  mcp__hj__model_get: "Read your record",
  mcp__hj__model_find: "Searched your record",
  mcp__hj__model_add: "Added to your record",
  mcp__hj__posting_save: "Saved the advert",
  mcp__hj__posting_gates: "Checked the gates",
  mcp__hj__profile_route: "Matched the line",
  mcp__hj__profile_gate: "Checked the hours and pay",
  mcp__hj__assess_facts: "Read the advert",
  mcp__hj__assess_gates: "Checked the gates",
  mcp__hj__assess_score: "Scored it",
  mcp__hj__assess_commit: "Recorded the score",
  mcp__hj__timeline_add: "Wrote the record",
  mcp__hj__log_entry: "Wrote the log",
  mcp__hj__profile_list: "Read your lines",
  mcp__hj__onboard_first: "Found the first three",
  mcp__hj__mail_search: "Searched the mail",
  mcp__hj__mail_thread: "Read a mail thread",
  mcp__hj__mail_message: "Read a message",
  mcp__hj__mail_attachment: "Saved an attachment",
  mcp__hj__mail_labels: "Read the mail labels",
  mcp__hj__mail_label_create: "Created a mail label",
  mcp__hj__mail_file: "Filed mail",
  mcp__hj__mail_draft: "Drafted a reply",
  mcp__hj__mail_notify: "Sent your notification",
  mcp__hj__mail_live: "Read new mail",
  mcp__hj__mail_review: "Sorted mail",
  mcp__hj__mail_decide: "Settled a message"
};
var human = (name) => String(name ?? "").replace(/^mcp__hj__/, "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
var words = (name) => WORDS[name] ?? human(name) ?? "Worked";
var textOf2 = (content) => (Array.isArray(content) ? content : []).map((b) => {
  if (typeof b === "string") return b;
  if (!b || typeof b !== "object") return "";
  return b.kind === "text" || b.type === "text" ? String(b.text ?? "") : "";
}).filter(Boolean).join("\n").trim();
function argsOf(raw) {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return {};
  }
}
function descriptionOf(args) {
  if (!args || typeof args !== "object") return "";
  const d = args.description ?? args.desc ?? args.summary;
  if (typeof d === "string" && d.trim()) return d.trim();
  if (typeof args.command === "string" && args.command.trim()) return args.command.trim().split("\n")[0].slice(0, 90);
  if (typeof args.path === "string") return args.path.split("/").pop();
  if (typeof args.file_path === "string") return args.file_path.split("/").pop();
  if (typeof args.query === "string") return args.query;
  return "";
}
var resultText = (root) => {
  if (!root || typeof root !== "object") return "";
  return textOf2(root.content ?? root.result?.content ?? root.result);
};
var shortSay = (text) => String(text ?? "").replace(/\n{3,}/g, "\n\n").trim();
var VIEWS = /* @__PURE__ */ new Set(["deck", "role", "roles", "choice", "schedule"]);
function deckParts(text) {
  const src = String(text ?? "");
  const re = /```([a-z][a-z-]*)[ \t]*([^\n]*)\n([\s\S]*?)```/g;
  const out = [];
  let at = 0;
  let m;
  while (m = re.exec(src)) {
    if (!VIEWS.has(m[1].toLowerCase())) continue;
    const before = src.slice(at, m.index).trim();
    if (before) out.push({ kind: "say", text: shortSay(before) });
    out.push({ kind: "view", lang: m[1].toLowerCase(), meta: String(m[2] ?? "").trim(), code: String(m[3] ?? "").trim() });
    at = m.index + m[0].length;
  }
  const rest = src.slice(at).trim();
  if (rest) out.push({ kind: "say", text: shortSay(rest) });
  return out.length ? out : src.trim() ? [{ kind: "say", text: src.trim() }] : [];
}
function threadItems({ order = [], node = () => void 0, running = false, staticThread = null, deck = false, browser = null } = {}) {
  const items = [];
  let turn = null;
  let tools = [];
  let work = [];
  let toolTurn = null;
  const flush = () => {
    if (!tools.length) return;
    items.push({
      kind: "action",
      icon: "check",
      text: tools.length === 1 ? tools[0].title : `Did ${tools.length} things`,
      body: { kind: "list", rows: tools.map((t, i) => ({ id: `${toolTurn}-${i}`, title: t.title, sub: t.sub, detail: t.detail })) }
    });
    tools = [];
  };
  for (const key of order) {
    const n = node(key);
    if (!n) continue;
    const t = n.location?.turn?.turn ?? n.data?.turn ?? null;
    if (t !== null && t !== turn) {
      flush();
      if (turn !== null) items.push({ kind: "time", text: timeOf2(n) });
      turn = t;
    }
    if (n.kind === "user" || n.kind === "steering") {
      const text = textOf2(n.data?.content ?? n.data?.message?.content);
      if (text && !/\btodo_write\b/.test(text) && !/^(Pack|Find and check|Prepare|Read the material)\b/.test(text)) items.push({ kind: "you", text, copyText: text });
      continue;
    }
    const data = n.data ?? n;
    const isAssistant = n.kind === "assistant" || n.kind === "assistant-step" || n.kind === "message" && data.role === "assistant";
    if (isAssistant) {
      const lists2 = [data.blocks, data.message?.blocks, data.message?.content, data.content];
      const blocks = lists2.find((x) => Array.isArray(x) && x.length) ?? [];
      const text = textOf2(blocks);
      if (text) items.push(...deckParts(text).map((part) => ({ ...part, copyText: text })));
      continue;
    }
    if (n.kind === "turn-error" || data.kind === "turn-error") {
      items.push({ kind: "error", text: String(data.message ?? data.code ?? "Hax stopped before it could finish.") });
      continue;
    }
    if (n.kind === "tool-call" || n.kind === "tool" || n.kind === "tool-result") {
      const root = data.root ?? data;
      if (root) {
        toolTurn = t;
        work.push(words(root.name));
        tools.push({
          title: words(root.name),
          sub: descriptionOf(argsOf(root.argsRaw ?? root.args)) || (root.phase === "preparing" ? "Getting ready" : "Done"),
          detail: resultText(root)
        });
      }
    }
  }
  flush();
  if (browser?.active && browser.actions?.length) items.push({ kind: "browser", browser });
  if (running) {
    const steps = work.length ? [work[work.length - 1]] : ["Reading your message"];
    items.push({ kind: "live", title: "Hax is working", steps });
  }
  if (!order.length && !running && staticThread?.items?.length) return staticThread.items;
  return items;
}
function timeOf2(n) {
  const ms = n.data?.time ?? n.time;
  if (!ms) return "Earlier";
  const d = new Date(ms);
  const today2 = /* @__PURE__ */ new Date();
  if (d.toDateString() === today2.toDateString()) return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
var sendWords = (text) => String(text ?? "").trim();

// app/LiveThread.jsx
function LiveThread({ thread, browser = null, useChat, useSession, inputActions, renderSlot, onRefresh, onWalk }) {
  const order = useChat ? useChat((s) => s.order) : [];
  const nodes = useChat ? useChat((s) => s.nodes) : null;
  const running = useSession ? useSession((s) => s.running) : false;
  const items = (0, import_react18.useMemo)(() => {
    try {
      return threadItems({ order, node: (key) => nodes?.get(key), running, staticThread: thread, deck: thread?.id === "today", browser });
    } catch {
      return thread?.items ?? [];
    }
  }, [order, nodes, running, thread]);
  const onSend = (text) => {
    if (!inputActions || !text.trim()) return;
    try {
      inputActions.setDraft(text);
      inputActions.submit();
    } catch (e) {
      console.warn("haxjobs: the composer could not send", e);
    }
  };
  const onCard = (it, answer2) => {
    const a = String(answer2?.label ?? answer2 ?? "").toLowerCase();
    if (answer2?.op?.name) {
      const { name, ...rest } = answer2.op;
      return op({ op: name, ...rest }).then(async (out) => {
        if (name === "walk_application") onWalk?.(it, out);
        try {
          await onRefresh?.();
        } catch (e) {
          console.warn("haxjobs: could not refresh after the answer", e);
        }
        return { ok: true, out };
      }).catch((e) => {
        console.warn("haxjobs: could not run the answer", e);
        const said = String(e?.message ?? e ?? "");
        const error = name === "mail_connect" && /client|config|not ready|not set up|gmail-client/i.test(said) ? "Email setup is not ready on this computer yet. You can connect later in You, under Notifications." : "That did not finish. Try again when you can.";
        return { ok: false, error };
      });
    }
    if (answer2?.reply) {
      onSend(answer2.reply);
      return;
    }
    if (!it?.app_id) return;
    const call = /get it ready|send|go ahead|apply/.test(a) ? op({ op: "walk_application", app_id: it.app_id }).then((out) => onWalk?.(it, out)).catch((e) => console.warn("haxjobs: could not prepare the role", e)) : /not this|never/.test(a) ? op({ op: "not_for_me", app_id: it.app_id }).catch((e) => console.warn("haxjobs: could not put the role aside", e)) : /done|remind/.test(a) ? Promise.resolve() : op({ op: "later", app_id: it.app_id, reason: "From Today" }).catch((e) => console.warn("haxjobs: could not keep the role", e));
    void call.then(() => onRefresh?.()).catch(() => {
    });
  };
  return /* @__PURE__ */ import_react18.default.createElement(Thread, { thread: { ...thread ?? {}, items }, onSend, onCard, renderSlot });
}

// app/HaxApp.jsx
var SEARCH = placeById("search");
function HaxApp({ useTheme, useChat, useSession, inputActions, renderSlot, currentId, onSelect, onNew, selectPanel, useDocumentPortal, useDocumentViewport }) {
  const { data, error: readError } = useApp();
  const [setup, setSetup] = (0, import_react19.useState)(void 0);
  const [skipped, setSkipped] = (0, import_react19.useState)(false);
  const [busy, setBusy] = (0, import_react19.useState)(false);
  const [error, setError] = (0, import_react19.useState)(null);
  const [walk, setWalk] = (0, import_react19.useState)(null);
  const [answer2, setAnswer] = (0, import_react19.useState)("");
  const [sent, setSent] = (0, import_react19.useState)(null);
  const [browser, setBrowser] = (0, import_react19.useState)(null);
  const routeKey = (0, import_react19.useSyncExternalStore)(placePaths.subscribe, () => `${placePaths.version("search")}|${placePaths.get("search")}`);
  const path = routeKey.slice(routeKey.indexOf("|") + 1);
  const at = (0, import_react19.useSyncExternalStore)(placePaths.subscribe, () => placePaths.here("search"));
  const role = at.startsWith("/t/") ? roles.find((r) => r.app_id === decodeURIComponent(at.slice(3))) : null;
  const crumb = role ? [role.company, role.role].filter(Boolean).join(", ") : null;
  const scheme = schemeOf(useTheme);
  const reload = () => appStore.reload();
  (0, import_react19.useEffect)(() => {
    appStore.ensure().catch((e) => setError(String(e?.message ?? e)));
  }, []);
  (0, import_react19.useEffect)(() => {
    if (data && setup === void 0) setSetup(data.onboarding ?? null);
  }, [data]);
  (0, import_react19.useEffect)(() => {
    if (!currentId) {
      setBrowser(null);
      return void 0;
    }
    let live = true;
    let timer = null;
    const read3 = async () => {
      try {
        const r = await fetch(`/haxjobs/browser?session=${encodeURIComponent(currentId)}`, { headers: { accept: "application/json" }, cache: "no-store" });
        const b = await r.json().catch(() => null);
        if (live) setBrowser(b?.ok ? b : null);
      } catch {
        if (live) setBrowser(null);
      } finally {
        if (live) timer = setTimeout(read3, 3e3);
      }
    };
    read3();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [currentId]);
  const saveAnswer = async (key, value) => {
    setError(null);
    try {
      const out = key === "path" ? await op({ op: "onboard_path", path: value }) : await op({ op: "onboard_answer", key, value });
      const view = await loadOnboarding();
      setSetup(view);
      return out.next ?? view.next;
    } catch (e) {
      setError(String(e?.message ?? e));
      throw e;
    }
  };
  const uploadDoc = async (file) => {
    const base64 = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
      r.onerror = () => reject(r.error ?? new Error("the file could not be read"));
      r.readAsDataURL(file);
    });
    const res = await fetch("/haxjobs/document", { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify({ name: file.name, base64, what: "CV" }) });
    const body = await res.json().catch(() => null);
    if (!res.ok || body?.ok === false) throw new Error(body?.error || "the CV could not be saved");
    return body.document?.stored ?? body.document?.name;
  };
  const startRead = async (name) => {
    try {
      await op({ op: name });
    } catch (e) {
      setError(String(e?.message ?? e));
    }
  };
  const refreshMail = async () => {
    const mail2 = await loadMail().catch(() => null);
    if (!data) {
      await reload();
      return mail2;
    }
    appStore.patch({ mail: mail2 });
    return mail2;
  };
  const connectMail = async () => {
    setError(null);
    const out = await op({ op: "mail_connect" });
    try {
      await refreshMail();
    } catch (e) {
      console.warn("haxjobs: could not refresh after connecting mail", e);
    }
    return out;
  };
  const walkThrough = (role2, out) => {
    setWalk({ ...role2, sessionId: out?.sessionId ?? null });
    if (role2?.url) {
      try {
        globalThis.open?.(role2.url, "_blank", "noopener");
      } catch {
      }
    }
  };
  const answerNeed = async () => {
    const card = needs?.card;
    if (!card || !answer2.trim()) return;
    try {
      await op({ op: "onboard_needs_answer", id: card.id, value: answer2.trim() });
      setAnswer("");
      await reload();
    } catch (e) {
      setError(String(e?.message ?? e));
    }
  };
  const markSent = async () => {
    if (!walk?.app_id) return;
    try {
      await op({ op: "mark_sent", app_id: walk.app_id });
      setSent({ company: walk.company, role: walk.role });
      setWalk(null);
      await reload();
    } catch (e) {
      setError(String(e?.message ?? e));
    }
  };
  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      const answers = setup?.answers ?? {};
      await op({ op: "onboard_finish" });
      const next = await reload();
      setSetup(next.onboarding ?? null);
      if (!answers.cv && !answers.linkedin && !next.onboarding?.first?.roles?.length) {
        const out = await op({ op: "onboard_first" });
        if (out.sessionId) onSelect?.(out.sessionId);
        setTimeout(() => {
          reload().catch(() => {
          });
        }, 12e3);
      } else if (!next.onboarding?.first?.roles?.length) {
        onNew?.();
      } else {
        onNew?.();
      }
    } catch (e) {
      setError(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  };
  const frame = (children) => /* @__PURE__ */ import_react19.default.createElement(PlaceFrame, { place: SEARCH, useTheme, select: selectPanel, crumb, extra: /* @__PURE__ */ import_react19.default.createElement(BrowserChip, { browser }), useDocumentPortal, useDocumentViewport }, children);
  if (!data && (readError || error)) return frame(/* @__PURE__ */ import_react19.default.createElement("p", { className: "hx-place-note", role: "alert" }, readError || error));
  if (setup === void 0 || !data) return frame(/* @__PURE__ */ import_react19.default.createElement(Loading, null));
  if (setup && setup.state !== "done" && !skipped) return frame(/* @__PURE__ */ import_react19.default.createElement(Welcome, { theme: scheme, view: setup, onAnswer: saveAnswer, onFinish: finish, onSkip: () => setSkipped(true), busy, error, onUpload: uploadDoc, onStartRead: startRead, mail: data?.mail ?? null, onMailConnect: connectMail }));
  return frame(
    /* @__PURE__ */ import_react19.default.createElement(import_react19.default.Fragment, null, /* @__PURE__ */ import_react19.default.createElement(ThreadRender.Provider, { value: (thread) => /* @__PURE__ */ import_react19.default.createElement(LiveThread, { thread, browser, useChat, useSession, inputActions, renderSlot, onRefresh: reload, onWalk: walkThrough }) }, /* @__PURE__ */ import_react19.default.createElement(MemoryRouter, { key: routeKey, initialEntries: [path] }, /* @__PURE__ */ import_react19.default.createElement(Follow, { place: SEARCH, select: selectPanel }), /* @__PURE__ */ import_react19.default.createElement(Routes, null, /* @__PURE__ */ import_react19.default.createElement(Route, { path: "/", element: /* @__PURE__ */ import_react19.default.createElement(TodayPage, null) }), /* @__PURE__ */ import_react19.default.createElement(Route, { path: "/t/:id", element: /* @__PURE__ */ import_react19.default.createElement(RolePage, null) }), /* @__PURE__ */ import_react19.default.createElement(Route, { path: "*", element: null })))), sent ? /* @__PURE__ */ import_react19.default.createElement("div", { className: "hx-toast", role: "status" }, /* @__PURE__ */ import_react19.default.createElement("span", { className: "grow" }, "Sent to ", sent.company, ". Hax is watching for a reply."), /* @__PURE__ */ import_react19.default.createElement("button", { className: "link", onClick: () => setSent(null) }, "Close")) : null, walk ? /* @__PURE__ */ import_react19.default.createElement("div", { className: "hx-walk-scrim", onClick: () => setWalk(null) }, /* @__PURE__ */ import_react19.default.createElement("div", { className: "hx-walk", role: "dialog", "aria-modal": "true", "aria-label": "Your application", onClick: (e) => e.stopPropagation() }, /* @__PURE__ */ import_react19.default.createElement("div", { className: "hx-walk-head" }, /* @__PURE__ */ import_react19.default.createElement("span", { className: "hx-walk-kicker" }, "Your application"), /* @__PURE__ */ import_react19.default.createElement("button", { className: "hx-icon-btn", "aria-label": "Close", onClick: () => setWalk(null) }, "\u2715")), /* @__PURE__ */ import_react19.default.createElement("h2", null, walk.company), /* @__PURE__ */ import_react19.default.createElement("p", { className: "muted" }, walk.role), needs?.card ? /* @__PURE__ */ import_react19.default.createElement("div", { className: "hx-walk-ask" }, /* @__PURE__ */ import_react19.default.createElement("label", { htmlFor: "hx-walk-answer" }, needs.card.question), /* @__PURE__ */ import_react19.default.createElement("textarea", { id: "hx-walk-answer", rows: 3, value: answer2, onChange: (e) => setAnswer(e.target.value), placeholder: "In your own words", autoFocus: true }), /* @__PURE__ */ import_react19.default.createElement("button", { className: "btn primary", onClick: answerNeed, disabled: !answer2.trim() }, "Save this answer")) : /* @__PURE__ */ import_react19.default.createElement("p", null, "Nothing else is missing right now. Hax is filling what your record knows."), (people ?? []).filter((p) => p.company === walk.company).slice(0, 2).map((p) => /* @__PURE__ */ import_react19.default.createElement("p", { key: p.id, className: "hx-walk-note" }, "Contact: ", p.name, p.role ? `, ${p.role}` : "")), /* @__PURE__ */ import_react19.default.createElement("p", { className: "hx-walk-note" }, "The application is open in a new tab. Hax will stop and ask you here, or in its chat, for every field your record cannot answer. Nothing is sent until you press Submit yourself."), /* @__PURE__ */ import_react19.default.createElement("div", { className: "row", style: { gap: 8, marginTop: 12, flexWrap: "wrap" } }, /* @__PURE__ */ import_react19.default.createElement("button", { className: "btn", onClick: () => {
      if (walk.sessionId) onSelect?.(walk.sessionId);
      setWalk(null);
    } }, "Open Hax's chat"), /* @__PURE__ */ import_react19.default.createElement("button", { className: "btn quiet", onClick: () => setWalk(null) }, "Close"), /* @__PURE__ */ import_react19.default.createElement("button", { className: "btn primary", onClick: markSent }, "I sent it")))) : null, error ? /* @__PURE__ */ import_react19.default.createElement("p", { className: "hx-app-error", role: "alert" }, error) : null)
  );
}
function BrowserChip({ browser }) {
  if (!browser?.active) return null;
  const doing = browser.status === "working" ? browser.action?.label : browser.status === "waiting" ? "Waiting for you" : browser.status === "blocked" || browser.status === "stopped" ? "Stopped" : "Idle";
  return /* @__PURE__ */ import_react19.default.createElement("span", { className: `hx-browser-chip ${browser.status}`, title: `${browser.host || "Browser"}: ${browser.action?.label || "working"}` }, /* @__PURE__ */ import_react19.default.createElement("span", { className: "dot" }), /* @__PURE__ */ import_react19.default.createElement("span", { className: "hx-browser-chip-host" }, browser.host || "Browser"), /* @__PURE__ */ import_react19.default.createElement("span", { className: "hx-browser-chip-action" }, doing));
}
function Loading() {
  return /* @__PURE__ */ import_react19.default.createElement("div", { className: "hx-loading" }, /* @__PURE__ */ import_react19.default.createElement("span", { className: "hx-pulse" }), /* @__PURE__ */ import_react19.default.createElement("span", null, "Reading your search\u2026"));
}

// app/Morning.jsx
var import_react20 = __toESM(require("react"), 1);

// app/morning.js
var MORNING_KIND = "haxjobs-morning";
var MORNING_EVENT = "haxjobs/morning";
var MORNING_OPEN_EVENT = "haxjobs:open-foryou";
var asList3 = (value) => Array.isArray(value) ? value : [];
var asText = (value) => typeof value === "string" ? value.trim() : "";
var asCount = (value) => typeof value === "number" && Number.isFinite(value) ? value : 0;
var maybeCount = (value) => typeof value === "number" && Number.isFinite(value) ? value : null;
function shapeMorning(read3) {
  const source = read3 && typeof read3 === "object" && !Array.isArray(read3) ? read3 : {};
  const cameRaw = source.came_in && typeof source.came_in === "object" && !Array.isArray(source.came_in) ? source.came_in : {};
  const replies = asList3(cameRaw.replies).filter((r) => r && typeof r === "object").map((r) => ({
    app_id: typeof r.app_id === "string" ? r.app_id : null,
    company: asText(r.company),
    kind: asText(r.kind),
    kind_label: asText(r.kind_label),
    text: asText(r.text)
  })).filter((r) => r.text || r.company || r.kind_label);
  const came_in = {
    found: asCount(cameRaw.found),
    worth_it: asCount(cameRaw.worth_it),
    put_aside: asCount(cameRaw.put_aside),
    replies,
    has: [cameRaw.found, cameRaw.worth_it, cameRaw.put_aside].some((v) => typeof v === "number" && Number.isFinite(v)) || replies.length > 0
  };
  const items = asList3(source.did).filter((d) => d && typeof d === "object" && asText(d.text)).map((d) => ({
    text: asText(d.text),
    go: d.go && typeof d.go === "object" && !Array.isArray(d.go) ? d.go : null
  }));
  const did = {
    items,
    long: items.length > 3 || items.reduce((n, d) => n + d.text.length, 0) > 280,
    foldLabel: "What I did"
  };
  const needs2 = asList3(source.needs).filter((n) => n && typeof n === "object" && typeof n.id === "string" && n.id).map((n) => ({
    id: n.id,
    title: asText(n.title) || n.id,
    state: asText(n.state),
    settled: n.state === "settled",
    settled_by: asText(n.settled_by),
    settled_when: asText(n.settled_when)
  }));
  const standingRaw = source.standing && typeof source.standing === "object" && !Array.isArray(source.standing) ? source.standing : {};
  const standing = {
    waiting: maybeCount(standingRaw.waiting),
    replied: maybeCount(standingRaw.replied),
    to_send: maybeCount(standingRaw.to_send),
    has: [standingRaw.waiting, standingRaw.replied, standingRaw.to_send].some((v) => typeof v === "number" && Number.isFinite(v))
  };
  return {
    id: asText(source.id),
    at: asText(source.at),
    when: asText(source.when),
    text: asText(source.text),
    urgent_at_build: maybeCount(source.urgent_at_build),
    came_in,
    did,
    needs: needs2,
    needsOpen: needs2.filter((n) => !n.settled),
    needsSettled: needs2.filter((n) => n.settled),
    standing,
    summary: asText(source.summary)
  };
}
function makeMorningDefinition() {
  return {
    kind: MORNING_KIND,
    target: "chat",
    match(event) {
      if (!event || event.type !== MORNING_EVENT) return null;
      const id = event.data?.id;
      if (typeof id !== "string" || !id.trim()) return null;
      return { id, role: "start" };
    },
    start(_context, match) {
      const id = match?.event?.data?.id;
      return { id: typeof id === "string" ? id : "" };
    },
    update(context) {
      return context.state;
    },
    buildViewNode(context) {
      const id = context?.state?.id;
      if (typeof id !== "string" || !id) return null;
      const first2 = context.start ?? context.matches?.[0] ?? null;
      const location2 = first2?.location ?? { kind: "unresolved" };
      return {
        key: context.key,
        kind: MORNING_KIND,
        id: context.id,
        target: "chat",
        anchorSeq: first2?.event?.seq ?? 0,
        location: location2,
        visibility: "visible",
        data: { id }
      };
    }
  };
}
var morningDefinition = makeMorningDefinition();

// app/Morning.jsx
var import_morning2 = __toESM(require_morning(), 1);
var REFRESH_MS = 15e3;
function openForYou() {
  try {
    globalThis.dispatchEvent?.(new Event(MORNING_OPEN_EVENT));
  } catch {
  }
}
function MorningNode({ node, useTheme }) {
  const id = typeof node?.data?.id === "string" ? node.data.id : "";
  const theme = schemeOf(useTheme);
  const [state2, setState] = (0, import_react20.useState)({ status: "loading", data: null, error: null });
  const [didOpen, setDidOpen] = (0, import_react20.useState)(false);
  (0, import_react20.useEffect)(() => {
    setDidOpen(false);
    if (!id) {
      setState({ status: "error", data: null, error: "This morning has no day id." });
      return void 0;
    }
    let live = true;
    setState({ status: "loading", data: null, error: null });
    const load = async () => {
      try {
        const read3 = await loadMorning(id);
        if (!live) return;
        if (read3 && typeof read3 === "object" && typeof read3.error === "string" && read3.error.trim()) {
          setState({ status: "error", data: null, error: read3.error.trim() });
          return;
        }
        setState({ status: "ready", data: shapeMorning(read3), error: null });
      } catch (error) {
        if (live) setState({ status: "error", data: null, error: String(error?.message ?? error) });
      }
    };
    load();
    const onFocus = () => {
      load();
    };
    const timer = setInterval(() => {
      load();
    }, REFRESH_MS);
    globalThis.addEventListener?.("focus", onFocus);
    return () => {
      live = false;
      clearInterval(timer);
      globalThis.removeEventListener?.("focus", onFocus);
    };
  }, [id]);
  const shaped = state2.data;
  const head = /* @__PURE__ */ import_react20.default.createElement("header", { className: "hx-morning-head" }, /* @__PURE__ */ import_react20.default.createElement("h3", null, "Morning"), /* @__PURE__ */ import_react20.default.createElement("time", { dateTime: id || void 0 }, id, shaped?.when ? `, ${shaped.when}` : ""));
  if (state2.status === "error") {
    return /* @__PURE__ */ import_react20.default.createElement("section", { className: "hx-morning", "data-theme": theme, "aria-label": "Morning" }, /* @__PURE__ */ import_react20.default.createElement("style", null, import_morning2.default), head, /* @__PURE__ */ import_react20.default.createElement("p", { className: "hx-morning-error", role: "alert" }, state2.error || "The morning could not be read."));
  }
  if (state2.status === "loading" || !shaped) {
    return /* @__PURE__ */ import_react20.default.createElement("section", { className: "hx-morning", "data-theme": theme, "aria-label": "Morning" }, /* @__PURE__ */ import_react20.default.createElement("style", null, import_morning2.default), head, /* @__PURE__ */ import_react20.default.createElement("p", { className: "hx-morning-note", role: "status" }, "Reading the morning\u2026"));
  }
  const needs2 = shaped.needs;
  const counts2 = [
    ["Found", shaped.came_in.found],
    ["Worth it", shaped.came_in.worth_it],
    ["Put aside", shaped.came_in.put_aside]
  ];
  const standing = [
    ["Waiting", shaped.standing.waiting],
    ["Replied", shaped.standing.replied],
    ["To send", shaped.standing.to_send]
  ].filter(([, value]) => value !== null);
  return /* @__PURE__ */ import_react20.default.createElement("section", { className: "hx-morning", "data-theme": theme, "aria-label": "Morning" }, /* @__PURE__ */ import_react20.default.createElement("style", null, import_morning2.default), head, shaped.text ? /* @__PURE__ */ import_react20.default.createElement("p", { className: "hx-morning-text" }, shaped.text) : null, shaped.came_in.has ? /* @__PURE__ */ import_react20.default.createElement("section", { className: "hx-morning-sec", "aria-label": "Came in" }, /* @__PURE__ */ import_react20.default.createElement("h4", null, "Came in"), /* @__PURE__ */ import_react20.default.createElement("dl", { className: "hx-morning-counts" }, counts2.map(([label, value]) => /* @__PURE__ */ import_react20.default.createElement("div", { key: label }, /* @__PURE__ */ import_react20.default.createElement("dt", null, label), /* @__PURE__ */ import_react20.default.createElement("dd", null, value)))), shaped.came_in.replies.length ? /* @__PURE__ */ import_react20.default.createElement("ul", { className: "hx-morning-list" }, shaped.came_in.replies.map((reply, i) => /* @__PURE__ */ import_react20.default.createElement("li", { key: `${reply.app_id ?? "reply"}-${i}` }, reply.kind_label ? /* @__PURE__ */ import_react20.default.createElement("span", { className: "hx-morning-kind" }, reply.kind_label) : null, /* @__PURE__ */ import_react20.default.createElement("span", { className: "hx-morning-reply" }, reply.text || reply.company)))) : null) : null, shaped.did.items.length ? /* @__PURE__ */ import_react20.default.createElement("section", { className: "hx-morning-sec", "aria-label": "What I did" }, shaped.did.long ? /* @__PURE__ */ import_react20.default.createElement("button", { type: "button", className: "hx-morning-fold", "aria-expanded": didOpen, onClick: () => setDidOpen((v) => !v) }, /* @__PURE__ */ import_react20.default.createElement("span", { className: "hx-morning-fold-mark", "aria-hidden": "true" }, didOpen ? "\u25BE" : "\u25B8"), /* @__PURE__ */ import_react20.default.createElement("span", null, shaped.did.foldLabel)) : /* @__PURE__ */ import_react20.default.createElement("h4", null, shaped.did.foldLabel), !shaped.did.long || didOpen ? /* @__PURE__ */ import_react20.default.createElement("ul", { className: "hx-morning-list" }, shaped.did.items.map((item, i) => /* @__PURE__ */ import_react20.default.createElement("li", { key: `did-${i}` }, /* @__PURE__ */ import_react20.default.createElement("span", { className: "hx-morning-did-text" }, item.text)))) : null) : null, needs2.length ? /* @__PURE__ */ import_react20.default.createElement("section", { className: "hx-morning-sec", "aria-label": "Needs you" }, /* @__PURE__ */ import_react20.default.createElement("h4", null, "Needs you"), /* @__PURE__ */ import_react20.default.createElement("ul", { className: "hx-morning-list" }, needs2.map((need) => /* @__PURE__ */ import_react20.default.createElement("li", { key: need.id, className: `hx-morning-need${need.settled ? " is-settled" : ""}` }, /* @__PURE__ */ import_react20.default.createElement("span", { className: "hx-morning-need-title" }, need.title), need.settled ? /* @__PURE__ */ import_react20.default.createElement("span", { className: "hx-morning-need-state" }, "Settled", need.settled_by ? ` by ${need.settled_by}` : "", need.settled_when ? `, ${need.settled_when}` : "") : /* @__PURE__ */ import_react20.default.createElement("button", { type: "button", className: "hx-morning-link", onClick: openForYou }, "For you"))))) : null, standing.length ? /* @__PURE__ */ import_react20.default.createElement("section", { className: "hx-morning-sec", "aria-label": "Standing" }, /* @__PURE__ */ import_react20.default.createElement("h4", null, "Standing"), /* @__PURE__ */ import_react20.default.createElement("div", { className: "hx-morning-standing" }, standing.map(([label, value]) => /* @__PURE__ */ import_react20.default.createElement("span", { key: label }, label, " ", /* @__PURE__ */ import_react20.default.createElement("strong", null, value))))) : null, shaped.summary && shaped.summary !== shaped.text ? /* @__PURE__ */ import_react20.default.createElement("p", { className: "hx-morning-summary" }, shaped.summary) : null);
}

// app/Run.jsx
var import_react21 = __toESM(require("react"), 1);

// app/atwork.js
var AT_WORK_LIMIT = 8;
var AT_WORK_GROUPS = Object.freeze([
  Object.freeze({ key: "now", label: "Now" }),
  Object.freeze({ key: "today", label: "Today" }),
  Object.freeze({ key: "earlier", label: "Earlier" })
]);
var clean = (value) => typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
function workTaskOf(summary, list, id) {
  const fromSummary = summary?.projectionValues?.["haxjobs.task"];
  if (fromSummary && typeof fromSummary === "object" && !Array.isArray(fromSummary)) return fromSummary;
  const fromStore = list?.projectionsBySession?.[id]?.values?.["haxjobs.task"];
  return fromStore && typeof fromStore === "object" && !Array.isArray(fromStore) ? fromStore : null;
}
function workLabel(summary, task) {
  const t = task && typeof task === "object" && !Array.isArray(task) ? task : null;
  const taskTitle = clean(t?.label) || clean(t?.title);
  if (taskTitle) return taskTitle;
  const title = clean(summary?.title);
  if (title) return title;
  const display = clean(summary?.displayTitle);
  if (display && display !== summary?.id) return display;
  const prompt = clean(t?.prompt);
  if (prompt) return prompt.length > 64 ? `${prompt.slice(0, 63).trimEnd()}\u2026` : prompt;
  return "Untitled";
}
function workStatus(summary, status, task) {
  if (status?.pendingInteraction) return "waiting";
  const running = status?.running ?? summary?.running ?? task?.running ?? false;
  if (running === true) return "running";
  const reason = task?.ended?.reason;
  if (status?.completionFailed === true) return "stopped";
  if (typeof reason === "string" && reason !== "" && reason !== "completed") return "stopped";
  return "done";
}
function atWorkRows({ list, workspaces, statuses, workspace, now = Date.now() } = {}) {
  void now;
  const ws = appWorkspace(workspaces?.items, workspace);
  const archived = new Set(workspaces?.archivedSessionIds ?? []);
  const byId = list?.byId ?? {};
  const ids = ws ? ws.sessionIds ?? [] : workspace ? [] : list?.ids ?? Object.keys(byId);
  const statusOf = (id) => typeof statuses?.get === "function" ? statuses.get(id) : statuses?.[id];
  const rows = [];
  for (const id of ids) {
    const summary = byId[id];
    if (!summary || summary.blank === true || archived.has(id)) continue;
    if (summary.origin === "subagent" || summary.origin === "side") continue;
    const task = workTaskOf(summary, list, id);
    const status = workStatus(summary, statusOf(id), task);
    const updatedAt = Number.isFinite(summary.updatedAt) ? summary.updatedAt : 0;
    rows.push({
      id,
      label: workLabel(summary, task),
      status,
      updatedAt,
      item: typeof task?.item === "string" ? task.item : null,
      current: (summary.retainedBy?.mainView ?? 0) > 0
    });
  }
  return rows.sort((a, b) => b.updatedAt - a.updatedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
var sameDay = (a, b) => {
  const left = new Date(a);
  const right = new Date(b);
  return left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth() && left.getDate() === right.getDate();
};
function atWorkGroups(input = {}) {
  const now = input.now ?? Date.now();
  const buckets = { now: [], today: [], earlier: [] };
  for (const row of atWorkRows({ ...input, now })) {
    if (row.status === "running" || row.status === "waiting") buckets.now.push(row);
    else if (sameDay(row.updatedAt, now)) buckets.today.push(row);
    else buckets.earlier.push(row);
  }
  return AT_WORK_GROUPS.map((group) => ({ ...group, rows: buckets[group.key] }));
}
function shownWorkRows(rows = [], showAll = false, limit = AT_WORK_LIMIT) {
  const list = Array.isArray(rows) ? rows : [];
  return showAll ? list : list.slice(0, limit);
}
function createLeadTalk() {
  let lead = null;
  let inspected = null;
  let lastMain = null;
  const aliveState = (id, alive) => Boolean(id) && (typeof alive === "function" ? alive(id) : true);
  return {
    get current() {
      return lead;
    },
    observe(mainId) {
      if (!mainId || mainId === lastMain) return;
      lastMain = mainId;
      if (inspected !== null && mainId === inspected) {
        inspected = null;
        return;
      }
      inspected = null;
      lead = mainId;
    },
    inspect(id) {
      inspected = id ?? null;
    },
    haxTarget({ mainId = null, alive } = {}) {
      if (lead && lead !== mainId && aliveState(lead, alive)) return { kind: "open", id: lead };
      if (mainId && aliveState(mainId, alive)) return { kind: "panel" };
      if (lead && aliveState(lead, alive)) return { kind: "open", id: lead };
      return { kind: "new" };
    }
  };
}

// app/run.js
var isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
var clean2 = (value) => typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
var bareName = (wireName) => String(wireName ?? "").split("__").at(-1) ?? "";
function humaniseBare(bare) {
  const text = clean2(String(bare ?? "").replace(/_/g, " "));
  return text ? text[0].toUpperCase() + text.slice(1) : "";
}
function joinBits(head, tail) {
  const after = clean2(tail);
  return after ? `${head}: ${after}` : head;
}
function clip(value, max = 80) {
  const text = clean2(value);
  if (!text) return "";
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}\u2026` : text;
}
function roleTitle(appId) {
  const words2 = String(appId ?? "").replace(/^\d{4}-\d{2}-\d{2}-/, "").split("-").filter(Boolean);
  while (words2.length > 1 && /^[a-z]{0,2}\d{2,}$/i.test(words2.at(-1))) words2.pop();
  const text = words2.join(" ");
  return text ? text[0].toUpperCase() + text.slice(1) : "";
}
function roleMapOf(roles2) {
  const map = /* @__PURE__ */ new Map();
  if (Array.isArray(roles2)) {
    for (const item of roles2) {
      if (isObject(item) && typeof item.app_id === "string" && item.app_id) map.set(item.app_id, item);
    }
  } else if (isObject(roles2)) {
    for (const [key, item] of Object.entries(roles2)) {
      if (isObject(item)) map.set(key, item);
    }
  }
  return map;
}
function roleLabel(appId, roles2) {
  if (typeof appId !== "string" || !appId) return "";
  const item = roleMapOf(roles2).get(appId);
  const company = clean2(item?.company);
  const title = clean2(item?.role);
  if (company && title) return `${company}, ${title}`;
  return roleTitle(appId);
}
var role$ = (a, roles2) => typeof a?.app_id === "string" && a.app_id ? roleLabel(a.app_id, roles2) : "";
function pathWords(path) {
  const p = String(path ?? "");
  if (!p) return "";
  const last = p.split("/").filter(Boolean).at(-1) ?? p;
  return last.replace(/\..*$/, "").replace(/[-_]/g, " ");
}
var RESPONSE_WORDS = {
  acknowledged: "they acknowledged it",
  interview: "an interview invitation",
  intro_call: "an intro call",
  screen: "an intro call",
  task: "a task to do",
  rejection: "turned down",
  offer: "an offer",
  no_response: "no response",
  reply: "a reply"
};
function eventWords(event, kind) {
  switch (event) {
    case "role/scored":
      return "scored";
    case "role/traced":
      return "checked on the employer's site";
    case "application/staged":
      return "packed";
    case "application/submitted":
      return "sent";
    case "response/received":
      return RESPONSE_WORDS[kind] ?? "a response";
    case "interview/scheduled":
      return "interview booked";
    case "outcome/recorded":
      return kind ? `closed, ${kind}` : "closed";
    case "hold/set":
      return "put aside";
    case "hold/lifted":
    case "hold/lift":
      return "back in play";
    case "role/saved":
      return "kept for later";
    case "role/unsaved":
      return "off the later list";
    case "strategy/observed":
      return "a note";
    case "outreach/sent":
      return "a message sent";
    case "lead/received":
      return "a lead came in";
    case "contact/found":
      return "a person found";
    case "contact/connected":
      return "a person connected";
    case "contact/closed":
      return "a person closed out";
    case "referral/received":
      return "a referral came in";
    case "timeline/corrected":
      return "a correction";
    default:
      return String(event ?? "an entry").replace(/[/_]/g, " ");
  }
}
function eventKind(args) {
  const fields = isObject(args?.fields) ? args.fields : {};
  for (const value of [args?.kind, fields.kind, args?.outcome, fields.outcome]) {
    if (typeof value === "string" && value) return value;
  }
  return void 0;
}
var OP_WORDS = {
  not_for_me: "Put aside",
  bring_back: "Brought back",
  later: "Kept for later",
  not_later: "Took off the later list",
  edit_fact: "Edited a fact",
  change_fact: "Started changing a fact",
  agree_proposal: "Agreed to a proposal",
  onboard_path: "Chose a line of work",
  onboard_answer: "Answered a setup question",
  onboard_read: "Started reading your material",
  onboard_linkedin: "Started reading your LinkedIn",
  onboard_first: "Started finding your first roles",
  prepare_role: "Started preparing the role",
  onboard_needs_answer: "Answered what Hax needed",
  onboard_pack: "Started packing the role",
  never_kind: "Ruled out a kind of work",
  onboard_finish: "Finished setup",
  walk_application: "Started walking you through the application",
  mark_sent: "Marked it as sent",
  prepare_interview: "Took up the interview prep",
  mail_connect: "Started connecting your email",
  mail_disconnect: "Started disconnecting your email",
  put_away: "Put an item away",
  bring_back_item: "Brought an item back",
  dismiss_update: "Dismissed an update",
  clear_updates: "Cleared updates",
  seen_foryou: "Marked For you as seen"
};
function mailFileSay(args) {
  const added = Array.isArray(args?.add_labels) ? args.add_labels.map(clean2).filter(Boolean) : [];
  const removed = Array.isArray(args?.remove_labels) ? args.remove_labels.map(clean2).filter(Boolean) : [];
  if (added.length && args?.archive === true) return joinBits("Archived and labelled the mail", added.join(", "));
  if (added.length) return joinBits("Labelled the mail", added.join(", "));
  if (args?.archive === true) return "Archived the mail";
  if (removed.length) return joinBits("Removed the mail label", removed.join(", "));
  return "Filed the mail";
}
var HJ_WORDS = {
  brief: { read: true, say: () => "Read the brief" },
  next: { read: true, say: () => "Checked what is due next" },
  timeline_status: { read: true, say: () => "Read where each role stands" },
  timeline_check: { read: true, say: () => "Checked the timeline is sound" },
  timeline_add: { say: (a, roles2) => joinBits(`Wrote to your timeline: ${eventWords(a?.event, eventKind(a))}`, role$(a, roles2)) },
  posting_save: { say: (a, roles2) => joinBits("Saved the advert", role$(a, roles2)) },
  posting_gates: { read: true, say: (a, roles2) => joinBits("Checked right to work and residence", role$(a, roles2)) },
  profile_gate: { read: true, say: (a, roles2) => joinBits("Checked hours, pay and contract", role$(a, roles2)) },
  profile_route: { read: true, say: (a, roles2) => joinBits("Matched the role to one of your profiles", role$(a, roles2)) },
  profile_list: { read: true, say: () => "Read your employment profiles" },
  draft_read: { read: true, say: (a, roles2) => joinBits("Read the draft", role$(a, roles2) || a?.company || a?.id || "") },
  draft_commit: { say: (a, roles2) => joinBits("Committed the draft", role$(a, roles2) || a?.company || a?.id || "") },
  draft_write: { say: (a, roles2) => joinBits("Wrote the draft", role$(a, roles2) || a?.company || a?.id || "") },
  draft_plan: { say: (a, roles2) => joinBits("Drafted the plan", role$(a, roles2) || a?.company || "") },
  draft_company: { say: (a, roles2) => joinBits("Drafted the company brief", role$(a, roles2) || a?.company || a?.name || "") },
  assess_status: { read: true, say: (a, roles2) => joinBits("Checked where the assessment stands", role$(a, roles2)) },
  assess_form: { say: (a, roles2) => joinBits("Saved the application form", role$(a, roles2)) },
  assess_source: { say: (a, roles2) => joinBits("Saved a source for the assessment", role$(a, roles2)) },
  assess_facts: { say: (a, roles2) => joinBits("Wrote what the advert says", role$(a, roles2)) },
  assess_second: { say: (a, roles2) => joinBits("Recorded the second reading", role$(a, roles2)) },
  assess_legitimacy: { say: (a, roles2) => joinBits("Checked the advert is genuine", role$(a, roles2)) },
  assess_class: { say: (a, roles2) => joinBits("Classed the role", role$(a, roles2)) },
  assess_gates: { say: (a, roles2) => joinBits("Checked the gates", role$(a, roles2)) },
  assess_evidence: { say: (a, roles2) => joinBits("Matched your evidence", role$(a, roles2)) },
  assess_score: { say: (a, roles2) => joinBits("Scored the role", role$(a, roles2)) },
  assess_against: { say: (a, roles2) => joinBits("Compared the role with your record", role$(a, roles2)) },
  assess_review: { say: (a, roles2) => joinBits("Wrote the review", role$(a, roles2)) },
  assess_commit: { say: (a, roles2) => joinBits("Committed the verdict", role$(a, roles2)) },
  assess_override: { say: (a, roles2) => joinBits("Recorded your override", role$(a, roles2)) },
  source_check: { read: true, say: (a) => joinBits("Checked the agency", a?.host ?? a?.name ?? "") },
  source_posting: { read: true, say: (a, roles2) => joinBits("Traced the advert to the employer", role$(a, roles2)) },
  agency: { read: true, say: (a) => joinBits("Looked up the agency", a?.name ?? "") },
  answer: { read: true, say: (a) => joinBits("Looked up how to answer", a?.question ?? "") },
  bank_add: { say: () => "Added an answer to your bank" },
  bank_set: { say: (a) => joinBits("Changed an answer in your bank", a?.id ?? a?.key ?? "") },
  bank_seen: { say: () => "Noted how a form question was answered" },
  model_get: { read: true, say: (a) => joinBits("Read your record", pathWords(a?.path)) },
  model_find: { read: true, say: (a) => joinBits("Searched your record", a?.query ?? a?.theme ?? "") },
  model_set: { say: (a) => joinBits("Changed your record", pathWords(a?.path)) },
  model_history: { say: (a) => joinBits("Recorded a change to your record", pathWords(a?.path)) },
  model_add: { say: (a) => joinBits("Added to your record", pathWords(a?.path)) },
  model_check: { read: true, say: () => "Checked the model is sound" },
  model_audit: { read: true, say: () => "Audited the model blocks" },
  model_status: { read: true, say: () => "Read the model at a glance" },
  model_names: { read: true, say: () => "Read the model names" },
  model_names_write: { say: () => "Wrote the model name registry" },
  model_rename: { say: (a) => joinBits("Renamed a model object", a?.to ?? "") },
  model_merge: { say: (a) => joinBits("Merged two model objects", a?.into ?? "") },
  model_migrate: { say: () => "Brought the model to the current schema" },
  model_lease: { say: (a) => `Model lease ${a?.action ?? "status"}` },
  modelling_show: { read: true, say: () => "Read the modelling plan" },
  modelling_set: { say: (a) => joinBits("Wrote the modelling plan", a?.plan?.headline ?? "") },
  modelling_agree: { say: () => "Recorded your agreement to the modelling plan" },
  modelling_check: { read: true, say: () => "Checked the modelling plan" },
  modelling_plan: { read: true, say: () => "Proposed a modelling plan" },
  modelling_merge: { read: true, say: () => "Merged the voices" },
  modelling_due: { read: true, say: () => "Checked whether the modelling plan needs work" },
  cv_edit: { say: (a) => joinBits("Edited a CV", a?.name ?? "") },
  pack: { say: (a, roles2) => joinBits("Packed the application", role$(a, roles2)) },
  pack_cv: { say: (a, roles2) => joinBits("Assembled the CV", role$(a, roles2)) },
  pack_reword: { say: (a, roles2) => joinBits("Reworded CV lines", role$(a, roles2)) },
  pack_tailor: { say: (a, roles2) => joinBits("Tailored the CV", role$(a, roles2)) },
  pack_commit: { say: (a, roles2) => joinBits("Staged the application", role$(a, roles2)) },
  lint: { read: true, say: () => "Checked the wording against your rules" },
  fill_record: { say: (a, roles2) => joinBits("Recorded the form as filled", role$(a, roles2)) },
  refill_plan: { read: true, say: (a, roles2) => joinBits("Planned a refill", role$(a, roles2)) },
  hold_set: { say: (a, roles2) => joinBits("Binned", role$(a, roles2) || a?.contact_id || "") },
  hold_lift: { say: (a, roles2) => joinBits("Taken out of the bin", role$(a, roles2) || a?.contact_id || "") },
  hold_list: { read: true, say: () => "Looked in the bin" },
  save_role: { say: (a, roles2) => joinBits("Kept for later", role$(a, roles2)) },
  unsave_role: { say: (a, roles2) => joinBits("Took off the later list", role$(a, roles2)) },
  saved_list: { read: true, say: () => "Listed the roles kept for later" },
  contact_add: { say: (a) => joinBits("Added a person to your book", a?.name ?? a?.contact_id ?? "") },
  contact_stage: { say: (a) => joinBits("Logged a message to", a?.contact_id ?? "") },
  contact_due: { read: true, say: () => "Checked who is due a follow-up" },
  contact_show: { read: true, say: () => "Read your people book" },
  contact_route: { read: true, say: () => "Worked out how to reach someone" },
  mail_live: { read: true, say: () => "Read the apply inbox" },
  mail_propose: { read: true, say: () => "Sorted the new mail" },
  mail_review: { read: true, say: () => "Reviewed the mail decisions" },
  mail_decide: { say: () => "Decided what a mail means" },
  mail_apply: { say: () => "Wrote the mail into your search" },
  mail_search: { read: true, say: (a) => joinBits("Searched your mail", clip(a?.q ?? "")) },
  mail_thread: { read: true, say: () => "Read the mail thread" },
  mail_message: { read: true, say: () => "Read the mail message" },
  mail_attachment: { read: true, say: (a) => joinBits("Downloaded the attachment", clip(a?.filename ?? "")) },
  mail_labels: { read: true, say: () => "Listed the mail labels" },
  mail_label_create: { say: (a) => joinBits("Created a mail label", clip(a?.name ?? "")) },
  mail_file: { say: (a) => mailFileSay(a) },
  mail_draft: { say: (a) => joinBits(a?.reply_to_message_id ? "Wrote a mail reply draft" : "Wrote a mail draft", clip(a?.subject ?? a?.to ?? "")) },
  mail_notify: { say: (a) => joinBits("Sent a mail notification", clip(a?.kind ?? "")) },
  foryou_tell: { say: (a) => joinBits("Added an update to For you", clip(a?.text ?? "")) },
  op_list: { read: true, say: () => "Looked up what you can ask for" },
  op_run: { say: (a, roles2) => joinBits(OP_WORDS[a?.name] ?? (a?.name ? String(a.name).replace(/_/g, " ") : "Ran an operation"), role$(a, roles2)) },
  handoff: { say: () => "Wrote the handoff for next time" },
  log_entry: { say: (a) => joinBits("Wrote the work log", a?.title ?? "") },
  document_add: { say: (a) => joinBits("Kept the document", a?.what ?? a?.file ?? "") },
  document_text: { read: true, say: (a) => joinBits("Read the document", a?.name ?? "") },
  document_list: { read: true, say: () => "Listed the documents" },
  onboard_notes: { read: true, say: () => "Read the notes to ask later" },
  onboard_set: { say: (a) => joinBits("Moved the first session on", a?.state ?? "") },
  onboard_positioning: { say: () => "Wrote what you are going for" },
  onboard_finish: { say: () => "Finished the first session" },
  profile_add: { say: (a) => joinBits("Kept a kind of work", a?.id ?? "") },
  profile_cut: { say: (a) => joinBits("Cut a kind of work", a?.id ?? "") },
  profile_gates: { say: () => "Set the hours and pay line" },
  onboard_ask: { say: (a) => joinBits("Recorded a question", a?.about ?? "") },
  onboard_gaps: { read: true, say: (a) => joinBits("Read the open gaps", a?.theme ?? "") },
  onboard_view: { read: true, say: () => "Read the first session" },
  onboard_note: { say: (a) => joinBits("Noted something to ask later", a?.kind ?? "") },
  site_find: { read: true, say: (a) => joinBits("Looked up a site", a?.host ?? a?.platform ?? "") },
  site_set: { say: (a) => joinBits("Updated a site record", a?.host ?? a?.site ?? a?.name ?? a?.platform ?? "") },
  review_record: { say: () => "Recorded a fresh-eyes review" },
  review_check: { read: true, say: () => "Checked the review is current" },
  surface_check: { read: true, say: (a) => joinBits("Checked a public profile", a?.surface ?? "") },
  surface_due: { read: true, say: () => "Checked what is due on your profiles" },
  map_where: { read: true, say: () => "Looked up where something lives" },
  map_check: { read: true, say: () => "Checked the repo map" },
  scripts: { read: true, say: () => "Listed the scripts" }
};
function hjTools() {
  return Object.keys(HJ_WORDS);
}
function readArgsValue(value) {
  if (isObject(value)) {
    if (typeof value.keys === "function") return readLazyArgs(value);
    return value;
  }
  if (typeof value === "string") return parseJsonObject(value) ?? {};
  return {};
}
function parseJsonObject(raw) {
  if (typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw);
    return isObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
function readLazyArgs(view) {
  const out = {};
  let keys = [];
  try {
    if (!isObject(view) || typeof view.keys !== "function") return out;
    const raw = view.keys();
    if (Array.isArray(raw)) keys = raw;
    else if (raw && typeof raw[Symbol.iterator] === "function") keys = [...raw];
  } catch {
    return out;
  }
  for (const key of keys) {
    if (typeof key !== "string" || !key) continue;
    let value;
    try {
      if (typeof view.value === "function") value = view.value(key);
    } catch {
      value = void 0;
    }
    if (value === void 0) {
      try {
        if (typeof view.text === "function") value = view.text(key);
      } catch {
        value = void 0;
      }
    }
    if (value !== void 0) out[key] = value;
  }
  return out;
}
function rolesOf(opts) {
  if (Array.isArray(opts)) return opts;
  return isObject(opts) ? opts.roles : void 0;
}
function hjSay(wireName, args, opts = {}) {
  const bare = bareName(wireName);
  const entry = HJ_WORDS[bare];
  if (!entry) return { say: humaniseBare(bare), write: false };
  let say = "";
  try {
    const a = readArgsValue(args);
    const value = entry.say(a, rolesOf(opts));
    say = typeof value === "string" && value ? value : humaniseBare(bare);
  } catch {
    say = humaniseBare(bare);
  }
  return { say, write: !entry.read };
}
function siteOf(value) {
  const raw = clean2(value);
  if (!raw) return "";
  try {
    const host = new URL(raw).hostname.replace(/^www\./i, "");
    return host || raw;
  } catch {
    return raw;
  }
}
function firstText(value) {
  if (typeof value === "string") return clean2(value);
  if (Array.isArray(value)) {
    for (const item of value) {
      const text = clean2(item);
      if (text) return text;
    }
  }
  return "";
}
function waitSay(args) {
  const text = firstText(args?.text);
  return text ? joinBits("Waited for text on the page", clip(text)) : "Waited for the page";
}
function navigateSay(args) {
  const type = typeof args?.type === "string" && args.type ? args.type : "url";
  if (type === "back") return "Went back";
  if (type === "forward") return "Went forward";
  if (type === "reload") return "Reloaded the page";
  const target = siteOf(args?.url);
  return target ? `Went to ${target}` : "Went to a page";
}
var BROWSER_WORDS = {
  list_pages: { say: () => "Listed the open pages" },
  new_page: { say: (a) => {
    const target = siteOf(a?.url);
    return target ? `Opened ${target}` : "Opened a new page";
  } },
  navigate_page: { say: (a) => navigateSay(a) },
  navigate: { say: (a) => navigateSay(a) },
  close_page: { say: () => "Closed the page" },
  select_page: { say: () => "Switched to the page" },
  take_snapshot: { say: () => "Read the page" },
  take_screenshot: { say: () => "Took a screenshot" },
  screenshot: { say: () => "Took a screenshot" },
  evaluate_script: { say: () => "Checked the page" },
  evaluate: { say: () => "Checked the page" },
  click: { say: () => "Clicked on the page" },
  click_at: { say: () => "Clicked on the page" },
  fill: { say: () => "Typed into a field" },
  fill_form: { say: () => "Filled the form" },
  type_text: { say: () => "Typed on the page" },
  press_key: { say: (a) => {
    const key = clip(a?.key ?? "", 40);
    return key ? `Pressed ${key}` : "Pressed a key";
  } },
  hover: { say: () => "Hovered on the page" },
  drag: { say: () => "Dragged on the page" },
  upload_file: { say: () => "Uploaded a file" },
  wait_for: { say: (a) => waitSay(a) },
  handle_dialog: { say: (a) => a?.action === "accept" ? "Accepted a dialog" : "Dismissed a dialog" },
  find: { say: (a) => joinBits("Found on the page", clip(a?.query ?? "")) },
  page_text: { say: () => "Read the page text" },
  batch: { say: () => "Did several things on the page" },
  compose: { say: () => "Typed a message" },
  screencast_start: { say: () => "Started recording the page" },
  screencast_stop: { say: () => "Stopped recording the page" },
  get_css_styles: { say: () => "Read the page styles" },
  get_console_message: { say: () => "Read a console message" },
  list_console_messages: { say: () => "Read the console messages" },
  get_network_request: { say: () => "Read a network request" },
  list_network_requests: { say: () => "Read the network requests" },
  performance_analyze_insight: { say: () => "Read the performance insight" },
  performance_start_trace: { say: () => "Started a performance trace" },
  performance_stop_trace: { say: () => "Stopped the performance trace" },
  emulate: { say: () => "Changed how the page is shown" },
  resize_page: { say: () => "Resized the page" },
  lighthouse_audit: { say: () => "Ran a Lighthouse audit" },
  get_tab_id: { say: () => "Looked up the tab" },
  open_devtools: { say: () => "Opened the developer tools" },
  get_devtools_comments: { say: () => "Read the page comments" },
  resolve_devtools_comment: { say: () => "Resolved a page comment" },
  reveal_in_devtools: { say: () => "Showed it in the developer tools" },
  list_extensions: { say: () => "Listed the extensions" },
  install_extension: { say: () => "Installed an extension" },
  uninstall_extension: { say: () => "Removed an extension" },
  reload_extension: { say: () => "Reloaded an extension" },
  trigger_extension_action: { say: () => "Used an extension" },
  list_webmcp_tools: { say: () => "Listed the page tools" },
  execute_webmcp_tool: { say: () => "Ran a page tool" },
  install_pwa: { say: () => "Installed the app" },
  uninstall_pwa: { say: () => "Removed the app" },
  launch_pwa: { say: () => "Opened the app" },
  get_os_app_state: { say: () => "Read the app state" },
  take_heapsnapshot: { say: () => "Took a memory snapshot" },
  close_heapsnapshot: { say: () => "Closed a memory snapshot" },
  get_heapsnapshot_summary: { say: () => "Read a memory snapshot summary" },
  get_heapsnapshot_details: { say: () => "Read memory snapshot details" },
  get_heapsnapshot_class_nodes: { say: () => "Read memory snapshot class nodes" },
  get_heapsnapshot_retainers: { say: () => "Read memory snapshot retainers" },
  get_heapsnapshot_retaining_paths: { say: () => "Read memory snapshot retaining paths" },
  get_heapsnapshot_edges: { say: () => "Read memory snapshot edges" },
  get_heapsnapshot_dominators: { say: () => "Read memory snapshot dominators" },
  get_heapsnapshot_duplicate_strings: { say: () => "Read duplicate strings in the snapshot" },
  get_heapsnapshot_object_details: { say: () => "Read memory snapshot object details" },
  compare_heapsnapshots: { say: () => "Compared memory snapshots" },
  query_heapsnapshot_objects: { say: () => "Searched a memory snapshot" },
  analyze_heapsnapshot_contexts: { say: () => "Looked at memory snapshot contexts" }
};
function browserTools() {
  return Object.keys(BROWSER_WORDS);
}
function browserSay(wireName, args) {
  const bare = bareName(wireName);
  const entry = BROWSER_WORDS[bare];
  if (!entry) return { say: humaniseBare(bare), write: false };
  let say = "";
  try {
    const a = readArgsValue(args);
    const value = entry.say(a);
    say = typeof value === "string" && value ? value : humaniseBare(bare);
  } catch {
    say = humaniseBare(bare);
  }
  return { say, write: false };
}
function toolSay(wireName, args, opts = {}) {
  const name = typeof wireName === "string" ? wireName : "";
  if (name.startsWith("mcp__hj__")) {
    const out = hjSay(name, args, opts);
    return { say: out.say, write: out.write, kind: "hj" };
  }
  if (name.startsWith("mcp__browser__")) {
    const out = browserSay(name, args);
    return { say: out.say, write: out.write, kind: "browser" };
  }
  return { say: humaniseBare(bareName(name)), write: false, kind: null };
}
function toolTools() {
  const names = /* @__PURE__ */ new Set();
  for (const tool of hjTools()) names.add(`mcp__hj__${tool}`);
  for (const tool of browserTools()) names.add(`mcp__browser__${tool}`);
  names.delete("ask_user_question");
  names.delete("mcp__ask_user_question");
  return [...names];
}
function toolArgs(block) {
  try {
    if (typeof block === "string") return parseJsonObject(block) ?? {};
    if (!isObject(block)) return {};
    if (Object.hasOwn(block, "args")) {
      const view = block.args;
      if (isObject(view)) return typeof view.keys === "function" ? readLazyArgs(view) : { ...view };
      if (typeof view === "string") return parseJsonObject(view) ?? {};
    }
    const legacy = parseJsonObject(block.argsRaw) ?? parseJsonObject(block.call?.argsRaw);
    if (legacy) return legacy;
    if (typeof block.argsRaw === "string" || typeof block.call?.argsRaw === "string") return {};
    const shell = "call" in block || "isError" in block || block.kind === "tool-result" || typeof block.phase === "string" && (block.phase === "preparing" || block.phase === "start");
    return shell ? {} : { ...block };
  } catch {
    return {};
  }
}
function toolArgsRaw(block) {
  try {
    if (typeof block === "string") return block;
    if (isObject(block)) {
      const fromCall = block.call?.argsRaw;
      if (typeof fromCall === "string" && fromCall.trim() !== "") return fromCall;
      if (typeof block.argsRaw === "string" && block.argsRaw.trim() !== "") return block.argsRaw;
    }
    const args = toolArgs(block);
    return Object.keys(args).length ? JSON.stringify(args, null, 2) : "";
  } catch {
    return "";
  }
}
function contentText(content) {
  if (typeof content === "string") return content;
  if (isObject(content)) {
    if ((content.type === "text" || content.kind === "text") && typeof content.text === "string") return content.text;
    return "";
  }
  if (!Array.isArray(content)) return "";
  const parts = [];
  for (const item of content) {
    if (typeof item === "string") {
      parts.push(item);
      continue;
    }
    if (!isObject(item)) continue;
    if (item.type !== "text" && item.kind !== "text") continue;
    if (typeof item.text === "string") parts.push(item.text);
  }
  return parts.join("\n");
}
function toolResultText(block) {
  try {
    if (typeof block === "string") return block;
    if (!isObject(block)) return "";
    const direct = contentText(block.content);
    if (direct) return direct;
    return contentText(block.result?.content ?? block.output ?? block.result);
  } catch {
    return "";
  }
}
function toolState(phase, block) {
  try {
    const p = typeof phase === "string" ? phase : "";
    if (p === "preparing") return "preparing";
    if (p === "start") return "running";
    const b = isObject(block) ? block : null;
    const settled = p === "result" || b !== null && ("kind" in b || "isError" in b || "content" in b || "error" in b);
    if (!settled) {
      if (b?.phase === "preparing") return "preparing";
      if (b?.phase === "start") return "running";
      return "running";
    }
    const code = b?.error?.code;
    if (typeof code === "string" && code.toLowerCase() === "interrupted") return "stopped";
    if (b?.isError === true) return "error";
    return "ok";
  } catch {
    return "running";
  }
}
function receiptLines(writes, opts = {}) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  const roleOpts = { roles: rolesOf(opts) };
  for (const write of Array.isArray(writes) ? writes : []) {
    if (!isObject(write) || typeof write.tool !== "string" || !write.tool) continue;
    const args = readArgsValue(write.args);
    const { say } = hjSay(write.tool, args, roleOpts);
    if (!say || seen.has(say)) continue;
    seen.add(say);
    out.push({ say, app_id: typeof args.app_id === "string" ? args.app_id : null });
  }
  return out;
}
function waitingQuestions(view) {
  try {
    if (!isObject(view)) return [];
    const nested = isObject(view.questions) ? view.questions : null;
    const active = Array.isArray(nested?.active) ? nested.active : Array.isArray(view.active) ? view.active : [];
    const settledList = Array.isArray(nested?.settled) ? nested.settled : Array.isArray(view.settled) ? view.settled : [];
    const settledIds = /* @__PURE__ */ new Set();
    for (const entry of settledList) {
      if (isObject(entry) && typeof entry.callId === "string" && entry.callId) settledIds.add(entry.callId);
    }
    const out = [];
    for (const item of active) {
      if (!isObject(item)) continue;
      const callId = clean2(item.callId);
      if (!callId || settledIds.has(callId)) continue;
      const state2 = typeof item.state === "string" ? item.state : "";
      if (state2 !== "open" && state2 !== "continued") continue;
      const questions = Array.isArray(item.questions) ? item.questions : [];
      const texts = [];
      for (const question of questions) {
        if (!isObject(question)) continue;
        const text = typeof question.question === "string" ? clean2(question.question) : clean2(question.text);
        if (text) texts.push(text);
      }
      if (!texts.length) continue;
      const count = texts.length;
      out.push({ callId, state: state2, text: texts.join(" / "), count, forYou: state2 === "continued" && count === 1 });
    }
    return out;
  } catch {
    return [];
  }
}
var ROLE_ID_PREFIX = /^\d{4}-\d{2}-\d{2}-/;
var STATUS_LABELS = {
  running: "Running",
  waiting: "Waiting on you",
  done: "Done",
  stopped: "Stopped"
};
function labelForRole(appId, role) {
  const pick = (candidate) => {
    if (!isObject(candidate)) return "";
    if (typeof candidate.app_id === "string" && candidate.app_id && candidate.app_id !== appId) return "";
    const company = clean2(candidate.company);
    const title = clean2(candidate.role);
    return company && title ? `${company}, ${title}` : "";
  };
  if (Array.isArray(role)) {
    return pick(role.find((item) => isObject(item) && item.app_id === appId));
  }
  if (isObject(role)) {
    if (Object.hasOwn(role, appId)) {
      const fromMap = pick(role[appId]);
      if (fromMap) return fromMap;
    }
    return pick(role);
  }
  return "";
}
function jobOf(item, role) {
  if (typeof item !== "string" || !ROLE_ID_PREFIX.test(item)) return null;
  const label = labelForRole(item, role) || roleTitle(item);
  return { app_id: item, label };
}
function runHeaderModel({ task, summary, status, role } = {}) {
  const t = isObject(task) ? task : null;
  const state2 = workStatus(summary, status, t);
  const hasItem = Boolean(clean2(t?.item));
  const hasSteps = Array.isArray(t?.steps) && t.steps.length > 0;
  const show = hasItem || hasSteps || state2 === "running" || state2 === "waiting" || state2 === "stopped";
  return {
    show,
    name: workLabel(summary, t),
    state: state2,
    statusLabel: STATUS_LABELS[state2] ?? "Done",
    tone: state2,
    job: jobOf(t?.item, role),
    canStop: state2 === "running"
  };
}

// app/Run.jsx
var RAW_MAX = 4e3;
var RESULT_MAX = 4e3;
var FAIL_MAX = 90;
var STATUS_FALLBACK = {
  running: "Running",
  waiting: "Waiting on you",
  done: "Done",
  stopped: "Stopped"
};
var clean3 = (value) => typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
function clip2(text, max = RAW_MAX) {
  const value = typeof text === "string" ? text : text == null ? "" : String(text);
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(0, max - 1))}\u2026`;
}
function firstLine(text, max = FAIL_MAX) {
  const value = typeof text === "string" ? text : text == null ? "" : String(text);
  const line = value.split("\n").map((part) => part.trim()).find(Boolean) ?? "";
  return clip2(line, max);
}
function useRoles() {
  useApp();
  (0, import_react21.useEffect)(() => {
    Promise.resolve(appStore.ensure()).catch(() => {
    });
  }, []);
  return roles;
}
function roleOfTask(task, list) {
  const id = typeof task?.item === "string" && task.item ? task.item : typeof task?.app_id === "string" ? task.app_id : "";
  if (!id || !Array.isArray(list)) return null;
  return list.find((role) => role && role.app_id === id) ?? null;
}
function hasSessionTitle(summary) {
  return clean3(summary?.title) !== "";
}
function RunHeader({ sessionId, useSessions, useSessionStatus, useProjection, useTheme, openJob, stopRun }) {
  const theme = schemeOf(useTheme);
  const summary = typeof useSessions === "function" ? useSessions((s) => s?.byId ? s.byId[sessionId] : void 0) : void 0;
  const status = typeof useSessionStatus === "function" ? useSessionStatus((s) => s?.get ? s.get(sessionId) : s?.[sessionId]) : void 0;
  const projectedTask = typeof useProjection === "function" ? useProjection("haxjobs.task") : void 0;
  const task = projectedTask ?? summary?.projectionValues?.["haxjobs.task"];
  const appRoles = useRoles();
  const role = roleOfTask(task, appRoles);
  const model = runHeaderModel({ task, summary, status, role });
  const [stopping, setStopping] = (0, import_react21.useState)(false);
  const [stopError, setStopError] = (0, import_react21.useState)(null);
  (0, import_react21.useEffect)(() => {
    if (model?.state === "running" && model?.canStop !== false) return;
    setStopping(false);
    setStopError(null);
  }, [sessionId, model?.state, model?.canStop]);
  if (!model || model.show !== true) return null;
  const statusWord = clean3(model.statusLabel) || STATUS_FALLBACK[model.state] || "Running";
  const showName = !hasSessionTitle(summary) && clean3(model.name) !== "";
  const label = `${clean3(model.name) || "Run"}: ${statusWord}`;
  const onStop = async () => {
    if (stopping) return;
    if (typeof stopRun !== "function") {
      setStopError("Could not stop this run. Try again.");
      return;
    }
    setStopping(true);
    setStopError(null);
    try {
      const result = await stopRun();
      if (result && typeof result === "object" && result.ok === false) {
        const why = result.error && typeof result.error === "object" ? result.error.message : "";
        throw new Error(typeof why === "string" && why ? why : "the run did not stop");
      }
    } catch (error) {
      console.warn("haxjobs: could not stop this run", error);
      setStopError("Could not stop this run. Try again.");
      setStopping(false);
    }
  };
  return /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-run-head", "data-theme": theme, "data-state": model.state, "data-tone": model.tone || void 0, "aria-label": label }, /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-run-status" }, /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-run-dot", "aria-hidden": "true" }), /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-run-state" }, statusWord)), showName ? /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-run-name" }, model.name) : null, model.job ? /* @__PURE__ */ import_react21.default.createElement(
    "button",
    {
      type: "button",
      className: "hx-run-job",
      title: "Open the job",
      "aria-label": `Open the job: ${model.job.label}`,
      onClick: () => {
        if (typeof openJob === "function") openJob(model.job.app_id);
      }
    },
    model.job.label
  ) : null, model.canStop ? /* @__PURE__ */ import_react21.default.createElement(
    "button",
    {
      type: "button",
      className: "hx-run-stop",
      disabled: stopping,
      "aria-busy": stopping ? "true" : void 0,
      onClick: onStop
    },
    stopping ? "Stopping\u2026" : "Stop"
  ) : null, stopError ? /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-run-error", role: "alert" }, stopError) : null);
}
function ToolRowView({ phase, block, toolName, callId, inspect, useDisclosure, useTheme }) {
  const theme = schemeOf(useTheme);
  const appRoles = useRoles();
  const args = toolArgs(block);
  const words2 = toolSay(toolName, args, { roles: appRoles });
  const state2 = toolState(phase, block);
  const raw = toolArgsRaw(block);
  const out = toolResultText(block);
  const disclosure = typeof useDisclosure === "function" ? useDisclosure() : { expanded: false, toggle: () => {
  } };
  const expanded = Boolean(disclosure?.expanded);
  const toggle = typeof disclosure?.toggle === "function" ? disclosure.toggle : () => {
  };
  const stateKey = String(state2 ?? "").toLowerCase();
  const failed = stateKey === "error" || stateKey === "failed" || block?.isError === true;
  const stopped = !failed && (stateKey === "stopped" || stateKey === "interrupted" || block?.error?.code === "interrupted");
  const working = !failed && !stopped && (phase === "preparing" || phase === "start" || stateKey === "running" || stateKey === "preparing" || stateKey === "working");
  const rowState = working ? phase === "preparing" || stateKey === "preparing" ? "preparing" : "running" : failed ? "error" : stopped ? "stopped" : "ok";
  const say = clean3(words2?.say) || clean3(args?.app_id ? roleTitle(args.app_id) : "") || clean3(String(toolName ?? "").replace(/^mcp__(?:hj|browser)__/, "").replace(/[_-]+/g, " ")) || "Tool call";
  const rehearsal = args?.dry_run === true || args?.dryRun === true;
  const errorLine = firstLine(out) || firstLine(block?.error?.message) || clean3(block?.error?.code) || "failed";
  const stateText = working ? "Working" : failed ? `Failed: ${errorLine}` : stopped ? "Stopped" : "";
  const rawText = typeof raw === "string" ? raw : raw && typeof raw === "object" ? JSON.stringify(raw, null, 2) : "";
  const outText = typeof out === "string" ? out : out && typeof out === "object" ? JSON.stringify(out, null, 2) : "";
  return /* @__PURE__ */ import_react21.default.createElement("div", { className: "hx-tool", "data-theme": theme, "data-state": rowState, "data-tool": toolName || void 0, "data-write": words2?.write ? "true" : void 0 }, /* @__PURE__ */ import_react21.default.createElement("button", { type: "button", className: "hx-tool-row", "aria-expanded": expanded, onClick: toggle }, /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-tool-lead", "aria-hidden": "true" }, /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-tool-dot" })), /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-tool-say" }, say), rehearsal ? /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-tool-tag", title: "A rehearsal: nothing changed" }, "Rehearsal") : null, stateText ? /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-tool-state" }, stateText) : null, /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-tool-chev", "aria-hidden": "true" }, "\u203A")), expanded ? /* @__PURE__ */ import_react21.default.createElement("div", { className: "hx-tool-body" }, rawText ? /* @__PURE__ */ import_react21.default.createElement("div", { className: "hx-tool-sec" }, /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-tool-label" }, "Call"), /* @__PURE__ */ import_react21.default.createElement("pre", { className: "hx-tool-pre" }, clip2(rawText, RAW_MAX))) : null, outText ? /* @__PURE__ */ import_react21.default.createElement("div", { className: "hx-tool-sec" }, /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-tool-label" }, "Result"), /* @__PURE__ */ import_react21.default.createElement("pre", { className: "hx-tool-pre" }, clip2(outText, RESULT_MAX))) : null, typeof inspect === "function" ? /* @__PURE__ */ import_react21.default.createElement("button", { type: "button", className: "hx-tool-inspect", onClick: () => inspect() }, "Open the full trace") : null) : null);
}
function Receipt({ turn, useProjection, useTheme }) {
  const theme = schemeOf(useTheme);
  const appRoles = useRoles();
  const receipt = typeof useProjection === "function" ? useProjection("haxjobs.receipt") : void 0;
  const task = typeof useProjection === "function" ? useProjection("haxjobs.task") : void 0;
  const questions = typeof useProjection === "function" ? useProjection("userQuestions") : void 0;
  const last = Number(task?.turn ?? 0);
  const n = Number(turn?.turn ?? turn ?? 0);
  if (last && n !== last) return null;
  const turns = receipt?.turns && typeof receipt.turns === "object" && !Array.isArray(receipt.turns) ? receipt.turns : {};
  const orderedKeys = Object.keys(turns).map((key) => Number(key)).filter((key) => Number.isFinite(key)).sort((a, b) => a - b);
  const orderedWrites = [];
  for (const key of orderedKeys) {
    const writes2 = turns[String(key)];
    if (Array.isArray(writes2)) orderedWrites.push(...writes2);
  }
  const currentWrites = Array.isArray(turns[String(n)]) ? turns[String(n)] : [];
  if (!last && currentWrites.length === 0) return null;
  const writes = last ? orderedWrites : currentWrites;
  const lines2 = receiptLines(writes, { roles: appRoles });
  const waiting = waitingQuestions(questions);
  if (lines2.length === 0 && waiting.length === 0) return null;
  const openForYou2 = () => {
    try {
      globalThis.dispatchEvent?.(new Event("haxjobs:open-foryou"));
    } catch {
    }
  };
  return /* @__PURE__ */ import_react21.default.createElement("section", { className: "hx-receipt", "data-theme": theme, role: "note", "aria-label": "What changed and what is waiting" }, lines2.length ? /* @__PURE__ */ import_react21.default.createElement("div", { className: "hx-receipt-sec" }, /* @__PURE__ */ import_react21.default.createElement("h4", { className: "hx-receipt-title" }, "Changed in your search"), /* @__PURE__ */ import_react21.default.createElement("ul", { className: "hx-receipt-list" }, lines2.map((line, i) => /* @__PURE__ */ import_react21.default.createElement("li", { key: `${line.app_id ?? "line"}-${i}`, className: "hx-receipt-line" }, /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-receipt-say" }, line.say))))) : null, waiting.length ? /* @__PURE__ */ import_react21.default.createElement("div", { className: "hx-receipt-sec" }, /* @__PURE__ */ import_react21.default.createElement("h4", { className: "hx-receipt-title" }, "Waiting on you"), /* @__PURE__ */ import_react21.default.createElement("ul", { className: "hx-receipt-list" }, waiting.map((item, i) => /* @__PURE__ */ import_react21.default.createElement("li", { key: item.callId ?? `wait-${i}`, className: "hx-receipt-wait" }, /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-receipt-say" }, item.text), item.forYou ? /* @__PURE__ */ import_react21.default.createElement("button", { type: "button", className: "hx-receipt-btn", onClick: openForYou2 }, "For you") : /* @__PURE__ */ import_react21.default.createElement("span", { className: "hx-receipt-hint" }, "Answer in the run"))))) : null);
}

// app/column.jsx
var import_react22 = __toESM(require("react"), 1);
var import_column = __toESM(require_column(), 1);
var ColumnStyle = () => /* @__PURE__ */ import_react22.default.createElement("style", null, import_column.default);
var leadTalk = createLeadTalk();
var notedLead = null;
function BrandMark({ size }) {
  return /* @__PURE__ */ import_react22.default.createElement("span", { className: "hxc-mark" }, /* @__PURE__ */ import_react22.default.createElement(HaxMark, { size: size ?? 24 }));
}
function BrandName() {
  return /* @__PURE__ */ import_react22.default.createElement("span", { className: "hxc-name" }, "Hax", /* @__PURE__ */ import_react22.default.createElement("b", null, "Jobs"));
}
function ColumnRow({ icon, label, active, wide, onClick, ariaCurrent }) {
  return /* @__PURE__ */ import_react22.default.createElement(
    "button",
    {
      type: "button",
      className: `hxc-row${active ? " active" : ""}`,
      "aria-label": label,
      "aria-current": ariaCurrent,
      title: label,
      onClick
    },
    /* @__PURE__ */ import_react22.default.createElement("span", { className: "hxc-row-icon", "aria-hidden": "true" }, /* @__PURE__ */ import_react22.default.createElement(Icon, { name: icon, size: wide ? 16 : 18 })),
    wide ? /* @__PURE__ */ import_react22.default.createElement("span", { className: "hxc-row-label" }, label) : null
  );
}
function openHax({ mainId, alive, openSession, startSession, selectPanel, workspaceId }) {
  const target = leadTalk.haxTarget({ mainId, alive });
  if (target.kind === "open" && typeof openSession === "function") {
    openSession(target.id);
    return;
  }
  if (target.kind === "new" && typeof startSession === "function") {
    startSession(workspaceId);
    return;
  }
  try {
    selectPanel?.(null);
  } catch (e) {
    console.warn("haxjobs: could not open the conversation", e);
  }
}
function Column({
  wide = true,
  expandSidebar,
  usePanelInfo,
  useSessions,
  useWorkspaces,
  useSessionStatus,
  useTheme,
  useSectionScroller,
  workspace,
  selectPanel,
  openSession,
  startSession
}) {
  const scheme = schemeOf(useTheme);
  const activePanel = typeof usePanelInfo === "function" ? usePanelInfo((s) => s?.activePanelId ?? null) : null;
  const list = typeof useSessions === "function" ? useSessions((s) => s) : null;
  const workspaces = typeof useWorkspaces === "function" ? useWorkspaces((s) => s) : null;
  const statuses = typeof useSessionStatus === "function" ? useSessionStatus((s) => s) : null;
  const [openGroups, setOpenGroups] = (0, import_react22.useState)({});
  const scroller = typeof useSectionScroller === "function" ? useSectionScroller() : null;
  const ws = appWorkspace(workspaces?.items, workspace);
  const mainId = mainViewSession(list, ws);
  (0, import_react22.useEffect)(() => {
    if (mainId) leadTalk.observe(mainId);
  }, [mainId]);
  (0, import_react22.useEffect)(() => {
    if (typeof startSession !== "function" || !ws?.workspaceId || mainId) return;
    if (typeof window !== "undefined" && window.location?.pathname && window.location.pathname !== "/") return;
    startSession(ws.workspaceId);
  }, [mainId, ws?.workspaceId]);
  (0, import_react22.useEffect)(() => {
    const leadId = leadTalk.current;
    if (!leadId || leadId === notedLead) return;
    notedLead = leadId;
    Promise.resolve(noteHome(leadId)).catch((error) => {
      if (notedLead === leadId) notedLead = null;
      console.warn("haxjobs: could not note the lead talk", error);
    });
  }, [mainId]);
  const alive = (id) => Boolean(id && list?.byId?.[id] && !(workspaces?.archivedSessionIds ?? []).includes(id));
  const select = (id) => {
    try {
      selectPanel?.(id);
    } catch (e) {
      console.warn("haxjobs: could not open the panel", e);
    }
  };
  const openRun = (id) => {
    leadTalk.inspect(id);
    if (typeof openSession === "function") openSession(id);
    else select(null);
  };
  const groups2 = atWorkGroups({ list, workspaces, statuses, workspace });
  const section = activePanel ? columnSectionOf(activePanel) : "hax";
  const workSection = /* @__PURE__ */ import_react22.default.createElement("section", { className: "hxc-work", "aria-label": "At work" }, /* @__PURE__ */ import_react22.default.createElement("div", { className: "hxc-section-title" }, "At work"), groups2.every((g) => !g.rows.length) ? /* @__PURE__ */ import_react22.default.createElement("p", { className: "hxc-empty" }, "Nothing at work yet.") : null, groups2.filter((g) => g.rows.length).map((group) => {
    const open = openGroups[group.key] === true;
    const rows = shownWorkRows(group.rows, open);
    const more = group.rows.length > rows.length;
    return /* @__PURE__ */ import_react22.default.createElement("div", { key: group.key, className: "hxc-work-group", role: "group", "aria-label": group.label }, /* @__PURE__ */ import_react22.default.createElement("div", { className: "hxc-group-title" }, group.label), rows.map((row) => /* @__PURE__ */ import_react22.default.createElement(
      "button",
      {
        key: row.id,
        type: "button",
        className: `hxc-work-row${row.current ? " current" : ""}`,
        title: `${row.label} (${row.status})`,
        "aria-current": row.current ? "true" : void 0,
        onClick: () => openRun(row.id)
      },
      /* @__PURE__ */ import_react22.default.createElement("span", { className: `hxc-work-dot ${row.status}`, "aria-hidden": "true" }),
      /* @__PURE__ */ import_react22.default.createElement("span", { className: "hxc-work-label hxc-ellipsis" }, row.label),
      /* @__PURE__ */ import_react22.default.createElement("span", { className: `hxc-work-status ${row.status}` }, row.status)
    )), more ? /* @__PURE__ */ import_react22.default.createElement(
      "button",
      {
        type: "button",
        className: "hxc-showall",
        onClick: () => setOpenGroups((state2) => ({ ...state2, [group.key]: true }))
      },
      "Show all"
    ) : null);
  }));
  const ref = wide && scroller?.bindScrollerRef ? scroller.bindScrollerRef : void 0;
  return /* @__PURE__ */ import_react22.default.createElement("div", { ref, className: `hxc-column${wide ? "" : " rail"}`, "data-theme": scheme, "data-sidebar-list-area": wide ? "" : void 0 }, /* @__PURE__ */ import_react22.default.createElement(ColumnStyle, null), COLUMN.map((entry) => {
    if (entry.id === "hax") {
      return /* @__PURE__ */ import_react22.default.createElement(
        ColumnRow,
        {
          key: "hax",
          icon: entry.icon,
          label: entry.label,
          active: section === "hax",
          ariaCurrent: section === "hax" ? "page" : void 0,
          wide,
          onClick: () => openHax({ mainId, alive, openSession, startSession, selectPanel, workspaceId: ws?.workspaceId })
        }
      );
    }
    if (entry.id === "atwork") {
      if (wide) return /* @__PURE__ */ import_react22.default.createElement(import_react22.default.Fragment, { key: "atwork" }, workSection);
      return /* @__PURE__ */ import_react22.default.createElement("button", { key: "atwork", type: "button", className: "hxc-row", "aria-label": "At work", title: "At work", onClick: () => expandSidebar?.() }, /* @__PURE__ */ import_react22.default.createElement("span", { className: "hxc-row-icon", "aria-hidden": "true" }, /* @__PURE__ */ import_react22.default.createElement(Icon, { name: entry.icon, size: 18 })));
    }
    const active = section === entry.id;
    return /* @__PURE__ */ import_react22.default.createElement(
      ColumnRow,
      {
        key: entry.id,
        icon: entry.icon,
        label: entry.label,
        active,
        ariaCurrent: active ? "page" : void 0,
        wide,
        onClick: () => select(entry.key)
      }
    );
  }));
}
function Foot({ wide, useTheme, setScheme, openYou }) {
  useApp();
  (0, import_react22.useEffect)(() => {
    appStore.ensure().catch(() => {
    });
  }, []);
  const scheme = schemeOf(useTheme);
  const first2 = person?.first ?? "You";
  return /* @__PURE__ */ import_react22.default.createElement("div", { className: `hxc-foot${wide === false ? " rail" : ""}` }, /* @__PURE__ */ import_react22.default.createElement(ColumnStyle, null), /* @__PURE__ */ import_react22.default.createElement("button", { type: "button", className: "hxc-person", onClick: () => openYou?.(), title: "You" }, /* @__PURE__ */ import_react22.default.createElement("span", { className: "hxc-avatar", "aria-hidden": "true" }, String(first2)[0]), wide === false ? null : /* @__PURE__ */ import_react22.default.createElement("span", { className: "hxc-person-name" }, first2)), wide === false ? null : /* @__PURE__ */ import_react22.default.createElement("button", { type: "button", className: "hxc-theme", onClick: () => setScheme?.(scheme === "dark" ? "light" : "dark"), "aria-label": scheme === "dark" ? "Light theme" : "Dark theme", title: "Light or dark" }, /* @__PURE__ */ import_react22.default.createElement(Icon, { name: scheme === "dark" ? "sun" : "moon", size: 16 })));
}

// app/entry.jsx
var inject = ["slots", "layout", "locale", "theme", "uiConversation"];
var NS = "haxjobs";
var SEARCH2 = placeById("search");
var OURS = -10;
var sessionsService = null;
var sessionsList = null;
var workspacesService = null;
var uiWorkspaceService = null;
var workspaceReady = false;
function workspacePath(config) {
  const fromConfig = config?.workspace;
  if (typeof fromConfig === "string" && fromConfig) return fromConfig;
  const injected = globalThis.__HAXJOBS_CONFIG__?.workspace;
  return typeof injected === "string" && injected ? injected : null;
}
var PRODUCT = "HaxJobs";
var DSH_PRODUCT = "DeepSeek Harness";
function keepTitle() {
  const rename = (value) => {
    const text = String(value ?? "");
    if (!text) return text;
    return text.split(DSH_PRODUCT).join(PRODUCT);
  };
  const apply2 = () => {
    const next = rename(document.title);
    if (next !== document.title) document.title = next;
  };
  apply2();
  if (typeof MutationObserver !== "function" || !document.head) return () => {
  };
  const observer = new MutationObserver(apply2);
  observer.observe(document.head, { subtree: true, childList: true, characterData: true });
  return () => observer.disconnect();
}
function ensureWorkspace(ctx, path) {
  if (!path || typeof ctx.inject !== "function") return;
  ctx.inject(["workspaces"], (c) => {
    workspacesService = c.workspaces;
    let done = false;
    const ensure = () => {
      if (done) return;
      const snapshot = c.workspaces.list?.getSnapshot?.();
      if (!snapshot || snapshot.phase && snapshot.phase !== "ready") return;
      const items = snapshot.items ?? [];
      if (appWorkspace(items, path)) {
        done = true;
        workspaceReady = true;
        return;
      }
      done = true;
      Promise.resolve(c.workspaces.create({ path })).catch((error) => console.warn("haxjobs: could not add the workspace", error)).finally(() => {
        workspaceReady = true;
      });
    };
    const stop = c.workspaces.list?.subscribe?.(() => ensure());
    ensure();
    return () => {
      done = true;
      stop?.();
      workspacesService = null;
    };
  });
}
function apply(ctx, config = {}) {
  const workspace = workspacePath(config);
  if (typeof ctx.effect === "function") ctx.effect(() => keepTitle());
  ensureWorkspace(ctx, workspace);
  if (typeof ctx.inject === "function") {
    ctx.inject(["sessions"], (c) => {
      sessionsService = c.sessions;
      sessionsList = c.sessions?.list ?? null;
      return () => {
        sessionsService = null;
        sessionsList = null;
      };
    });
  }
  if (typeof ctx.inject === "function") {
    ctx.inject(["uiWorkspace"], (c) => {
      uiWorkspaceService = c.uiWorkspace;
      return () => {
        uiWorkspaceService = null;
      };
    });
  }
  const openSession = (id) => {
    uiWorkspaceService?.openSession?.(id);
  };
  const startSession = (workspaceId) => {
    uiWorkspaceService?.startSession?.(workspaceId);
  };
  const openMain = (id) => {
    openSession(id);
  };
  const retain = (id) => {
    if (!sessionsService) throw new Error("haxjobs: the session service is not ready");
    return sessionsService.retain(id, { source: "haxjobsApp", facets: { conversation: true } });
  };
  const create = (workspaceId) => {
    if (!sessionsService) throw new Error("haxjobs: the session service is not ready");
    return sessionsService.create({ workspaceId, agentPreset: "hax" });
  };
  const select = (id) => ctx.layout.selectPanel(id);
  const setScheme = (scheme) => {
    try {
      ctx.theme?.setTheme?.(scheme);
    } catch (e) {
      console.warn("haxjobs: could not change the theme", e);
    }
  };
  const openJob = (appId) => go(`/t/${encodeURIComponent(appId)}`, select);
  const stopRun = async (sessionId) => {
    if (!sessionsService || typeof sessionsService.using !== "function") throw new Error("the session service is not ready");
    await sessionsService.using(sessionId, { source: "haxjobsApp" }, (ref) => ref.binding.session.cancel());
  };
  ctx.effect(() => ctx.slots.inject("main", () => ctx.slots.register({
    name: "main",
    key: SEARCH2.key,
    locale: NS,
    children: { "haxjobs.app": { kind: "single", scope: "session" } },
    inject: () => ({ retain, create, openMain, workspace, selectPanel: select })
  }, AppRoot)));
  ctx.effect(() => ctx.slots.inject("haxjobs.app", () => ctx.slots.register({
    name: "haxjobs.app",
    locale: NS
  }, HaxApp)));
  for (const place of PLACES) {
    if (place.id === SEARCH2.id) continue;
    const Panel = (props) => /* @__PURE__ */ import_react23.default.createElement(PlacePanel, { ...props, place });
    Panel.displayName = `Place(${place.id})`;
    ctx.effect(() => ctx.slots.inject("main", () => ctx.slots.register({
      name: "main",
      key: place.key,
      locale: NS,
      inject: () => ({ select, setScheme })
    }, Panel)));
  }
  ctx.effect(() => ctx.slots.inject("sidebar.workspaces", () => ctx.slots.register({
    name: "sidebar.workspaces",
    priority: OURS,
    inject: () => ({ workspace, selectPanel: select, openSession, startSession })
  }, Column)));
  ctx.effect(() => ctx.slots.inject("conversation.header.leading", () => ctx.slots.register({
    name: "conversation.header.leading",
    priority: OURS,
    inject: () => ({ select })
  }, ConversationForYou)));
  ctx.effect(() => ctx.slots.inject("conversation.session.header.actions", () => ctx.slots.register({
    name: "conversation.session.header.actions",
    id: "haxjobs-run",
    order: 10,
    locale: NS,
    inject: (sessionId) => ({ openJob, stopRun: () => stopRun(sessionId) })
  }, RunHeader)));
  for (const tool of toolTools()) {
    ctx.effect(() => ctx.slots.inject("tool.call.toolview", () => ctx.slots.register({
      name: "tool.call.toolview",
      key: tool,
      locale: NS
    }, ToolRowView)));
  }
  ctx.effect(() => ctx.slots.inject("conversation.chat.turnTail", () => ctx.slots.register({
    name: "conversation.chat.turnTail",
    id: "haxjobs-receipt",
    order: 50,
    locale: NS
  }, Receipt)));
  ctx.effect(() => ctx.uiConversation.events.register(morningDefinition));
  ctx.effect(() => ctx.slots.inject("conversation.chat.node", () => ctx.slots.register({
    name: "conversation.chat.node",
    key: MORNING_KIND
  }, MorningNode)));
  ctx.effect(() => ctx.slots.inject("sidebar.brand.mark", () => ctx.slots.register({ name: "sidebar.brand.mark", priority: OURS }, BrandMark)));
  ctx.effect(() => ctx.slots.inject("sidebar.brand.name", () => ctx.slots.register({ name: "sidebar.brand.name", priority: OURS }, BrandName)));
  ctx.effect(() => ctx.slots.inject("sidebar.settings", () => ctx.slots.register({
    name: "sidebar.settings",
    priority: OURS,
    inject: () => ({ setScheme, openYou: () => go("/you", select) })
  }, Foot)));
}
var shape = {
  threadItems,
  sendWords,
  chatRows,
  appWorkspace,
  mainViewSession,
  fill,
  mailStatus,
  mailConnected,
  mailNeedsReconnect,
  setupScreens,
  setupTarget,
  PLACES,
  COLUMN,
  ownerOf,
  forYouCount,
  runningCount,
  columnSectionOf,
  placeSubnav,
  atWorkGroups,
  atWorkRows,
  shownWorkRows,
  workStatus,
  workLabel,
  workTaskOf,
  createLeadTalk,
  AT_WORK_LIMIT,
  AT_WORK_GROUPS,
  shapeForyou,
  compareNeeds,
  compareUpdates,
  parseQuestionId,
  unseenIds,
  isPrefixReply,
  goPath,
  loadFolds,
  saveFolds,
  loadPopped,
  savePopped,
  markPopped,
  urgentPopup,
  popupOnce,
  morningDefinition,
  shapeMorning,
  MORNING_KIND,
  MORNING_EVENT,
  toolSay,
  toolTools,
  toolState,
  toolArgs,
  toolArgsRaw,
  toolResultText,
  receiptLines,
  waitingQuestions,
  runHeaderModel,
  hjSay,
  hjTools,
  browserSay,
  browserTools,
  JOB_TAB_IDS,
  JOB_TAB_LABELS,
  JOB_TAB_ABOUT,
  JOB_TAB_EMPTY,
  JOB_TRACK,
  OUT_PAPERS,
  TASK_NOTE,
  shapeJobs,
  activeJobTab,
  tabEmpty,
  watchSummary,
  foundText,
  rowQuiet,
  flagHot,
  rowFlags,
  rowActions,
  opIsTask,
  stageN,
  trackSteps,
  endedLabel,
  whenText,
  shapeFacts,
  paperOf,
  outPapers,
  rolePathName,
  stepResult,
  stepLabel,
  stepMeta,
  assessSteps,
  failedGates,
  contestGateOf,
  contestedWords,
  recordOf,
  whoAnswers,
  parseSendFields,
  claimCounts,
  accountText,
  applyingCards,
  applyingSteps,
  canCheck,
  canGetReady,
  canWalk,
  canMarkSent,
  assessSummary,
  fieldLabel,
  afterEvents,
  storyLines,
  personRows,
  safeUrl
};
var entry_default = { inject, apply, shape };

    })(haxRequire, __haxModule, __haxModule.exports)
    return __haxModule.exports.default || __haxModule.exports
  },
})
