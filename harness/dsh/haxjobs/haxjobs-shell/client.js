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
// haxjobs-shell, Client half: HaxJobs' window.
//
// A classic module for window.__ModuleLoader__, like harness/dsh/hax/hax-label/client.js.
//
// Plan 017a S5 made the front door: a page in the window's `main` seat. Plan 017b S1 makes the app own the window: the
// shipped sidebar (`ui-sidebar`) is not in the bundle (switched off in 017b S1, cut from haxjobs-web in Plan 018), and this
// module registers the left column itself, as the only occupant of the frame's `sidebar` seat. The column declares two of the seats the shipped sidebar declared, so the plugins that fill them still do:
// - `sidebar.settings`: ui-settings-general draws its Settings row there;
// - `sidebar.panellist`: the Plugins page and Automation tasks register their entries; the column lists them, folded,
//   under System.
// `sidebar.workspaces` (the folder-and-sessions list) is not declared, so it is not drawn (owner, 2026-11-24: "is that
// Workspaces section needed? then thats 2 sidebar").
//
// Each view is its own page in `main` (key `haxjobs-<view>`), chosen with `layout.selectPanel(key)`; the column marks the
// one `usePanelInfo` says is shown. Chat hands `main` back to the conversation (`selectPanel(null)`).
//
// Data: only GET /haxjobs/read?q=brief|next|people (haxjobs-data, 017a S3), kept in one store the column and the pages
// share. Nothing here writes, sends or submits. The held list, the call key and the app's visible name come from the
// host half's page global `__HAXJOBS_CONFIG__`: no code below spells the name (owner, 2026-11-24, the rename).
//
// The look: DSH's theme tokens (`--dsw-alias-*`, read from the running page 2026-11-25), so light and dark follow the
// host, with the reference mockup's density (plans/017-running-view-mockup.html): 32px rows, 13px type, one accent.
    const React = require('react')
    const h = React.createElement
    const NS = 'haxjobs'
    const KEY = (id) => `haxjobs-${id}`

    // ---- Plan 029 Part D: motion, and the themes' names ----
    //
    // One motion vocabulary for everything the app draws (B.2's list from the prototype), and the five themes from the
    // prototype's themes.css. The colours live in THEME_CSS below as --hj-* tokens; SKINS is what Appearance shows.
    const MOTION_KEY = 'haxjobs.motion.v1'
    const SKIN_KEY = 'haxjobs.skin.v1'
    const pref = (key, allowed, fallback) => {
      try { const v = globalThis.localStorage?.getItem(key); return allowed.includes(v) ? v : fallback } catch { return fallback }
    }
    const MOTION = Object.freeze({
      ease: [0.2, 0.7, 0.2, 1],
      enter: { duration: 0.22, ease: [0.2, 0.7, 0.2, 1] },
      fast: { duration: 0.15, ease: [0.2, 0.7, 0.2, 1] },
      spring: { type: 'spring', stiffness: 500, damping: 40 },
      springSoft: { type: 'spring', stiffness: 500, damping: 32 },
      press: { scale: 0.96 },
      rise: 8,
      stagger: 0.03,
    })
    /** The props of an item rising 8 px and fading in, staggered by its place in a list. */
    const riseIn = (i = 0) => ({ initial: { opacity: 0, y: MOTION.rise }, animate: { opacity: 1, y: 0 }, transition: { ...MOTION.enter, delay: Math.min(i, 12) * MOTION.stagger } })
    const motionStore = createStore(pref(MOTION_KEY, ['Full', 'Off'], 'Full'))
    function setMotion(next) {
      if (next !== 'Full' && next !== 'Off') return
      motionStore.set(next)
      try { globalThis.localStorage?.setItem(MOTION_KEY, next) } catch {}
    }
    const SKINS = Object.freeze([
      { id: 'hax', name: 'Hax', note: 'The default', dark: { bg: '#111111', paper: '#1b1b1b', ink: '#edebe5', accent: '#1c9ce5' }, light: { bg: '#f6f5f1', paper: '#ffffff', ink: '#111111', accent: '#1c9ce5' } },
      { id: 'paper', name: 'Paper', note: 'Warm and editorial', dark: { bg: '#1a1714', paper: '#221e1a', ink: '#efe7da', accent: '#e07a50' }, light: { bg: '#f4efe6', paper: '#fbf8f2', ink: '#1f1b16', accent: '#c2603a' } },
      { id: 'slate', name: 'Slate', note: 'Cool and precise', dark: { bg: '#0f1115', paper: '#161920', ink: '#e6e8ee', accent: '#7c7cf0' }, light: { bg: '#f3f4f7', paper: '#ffffff', ink: '#14161c', accent: '#5b5bd6' } },
      { id: 'moss', name: 'Moss', note: 'Soft and quiet', dark: { bg: '#121411', paper: '#191c18', ink: '#e5e9e1', accent: '#74b383' }, light: { bg: '#f2f3ef', paper: '#fbfbf8', ink: '#171a16', accent: '#4f8a5b' } },
      { id: 'contrast', name: 'Contrast', note: 'Easiest to read', dark: { bg: '#000000', paper: '#0a0a0a', ink: '#ffffff', accent: '#4da3ff' }, light: { bg: '#ffffff', paper: '#ffffff', ink: '#000000', accent: '#0057d9' } },
    ])
    const skinIds = SKINS.map((s) => s.id)
    const skinStore = createStore(pref(SKIN_KEY, skinIds, 'hax'))
    function setSkin(next) {
      if (!skinIds.includes(next)) return
      skinStore.set(next)
      try { globalThis.localStorage?.setItem(SKIN_KEY, next) } catch {}
      try { globalThis.document?.documentElement?.setAttribute('data-hj-skin', next) } catch {}
    }
    try { globalThis.document?.documentElement?.setAttribute('data-hj-skin', pref(SKIN_KEY, skinIds, 'hax')) } catch {}
    // ---- Plan 029 Part D: Hax's signature, the box with a visor and one eye. The eye is the only part that moves,
    // because Hax's work is reading: it rests at the left, sweeps while Hax works, hops when done, and a ring pulses
    // when something needs the person. Colours come from the theme.
    const SCAN = { duration: 1.6, ease: [0.45, 0, 0.55, 1] }
    function HaxMark({ size = 26, state = 'idle' }) {
      const { motion, useReducedMotion } = motionLib()
      const still = useReducedMotion()
      const eye = {
        idle: { cx: 59, cy: 107 },
        working: still ? { cx: 109, cy: 107 } : { cx: [59, 159, 59], cy: 107 },
        done: still ? { cx: 59, cy: 107 } : { cx: 59, cy: [107, 92, 107] },
        needs: { cx: 59, cy: 107 },
      }[state] ?? { cx: 59, cy: 107 }
      const eyeT = state === 'working' && !still ? { ...SCAN, repeat: Infinity } : { duration: 0.35, ease: MOTION.ease }
      return h('svg', { width: size, height: size, viewBox: '0 0 242 242', className: `hax-mark is-${state}`, 'aria-hidden': 'true' },
        h('g', { transform: 'translate(10,10)' },
          h('rect', { x: 12, y: 12, width: 210, height: 210, rx: 34, fill: 'var(--hj-accent, #1c9ce5)' }),
          h('rect', { x: 3, y: 3, width: 204, height: 204, rx: 31, fill: 'var(--hj-mark, #1b1b1b)', stroke: 'var(--hj-mark-edge, #000)', strokeWidth: 6 }),
          h('rect', { x: 42, y: 90, width: 134, height: 34, rx: 17, fill: 'var(--hj-accent, #1c9ce5)' }),
          state === 'needs' && !still
            ? h(motion.circle, { cx: 59, cy: 107, r: 14, fill: 'var(--hj-accent, #1c9ce5)', initial: { r: 14, opacity: 0.6 }, animate: { r: [14, 30], opacity: [0.6, 0] }, transition: { duration: 1.6, repeat: Infinity, ease: 'easeOut' } })
            : null,
          h(motion.circle, { r: 14, fill: '#fff', initial: { cx: 59, cy: 107 }, animate: eye, transition: eyeT }),
          [71, 111, 151].map((cx, i) => h(motion.circle, {
            key: cx, cx, cy: 159, r: 9, fill: 'var(--hj-mark-dots, #3a3a3a)',
            animate: state === 'working' && !still ? { opacity: [0.35, 1, 0.35] } : state === 'done' ? { fill: 'var(--hj-accent, #1c9ce5)' } : { opacity: 1 },
            transition: state === 'working' ? { duration: 1.2, repeat: Infinity, delay: i * 0.2 } : { duration: 0.3, delay: i * 0.08 },
          }))))
    }

    /**
     * Plan 029 B1: every motion component the app draws sits under DSH's page, so each of the app's roots wraps its
     * content in this. `reducedMotion` is the person's Motion setting; "user" keeps the computer's own setting honoured.
     */
    function MotionRoot({ pref: mode = 'Full', children }) {
      const { MotionConfig } = motionLib()
      return h(MotionConfig, { reducedMotion: mode === 'Off' ? 'always' : 'user' }, children)
    }
    // The rename of 2026-12-07 (HaxApp to Haxjobs): the theme, the sent marks and the open papers carry over once. The
    // home chat does not: it lived in the sandbox copy, and the app's home chat now runs in the real search.
    try {
      for (const k of ['theme', 'sent', 'canvas']) {
        const from = `haxapp.${k}.v1`, to = `haxjobs.${k}.v1`
        const old = globalThis.localStorage?.getItem(from)
        if (old != null && globalThis.localStorage.getItem(to) == null) globalThis.localStorage.setItem(to, old)
      }
    } catch {}

    // ---- shaping: plain functions, tested in harness/dsh/haxjobs/test/haxjobs-shell.test.mjs ----

    /** An app_id as words: the date dropped, the first letter capitalised. */
    function humanise(appId) {
      const words = String(appId ?? '').replace(/^\d{4}-\d{2}-\d{2}-/, '').split('-').filter(Boolean).join(' ')
      return words.charAt(0).toUpperCase() + words.slice(1)
    }

    /** A watch-tower inbox line ("Company: Role | Place | ...") as its parts. */
    function inboxRole(entry) {
      const parts = String(entry?.line ?? '').split(' | ')
      const head = parts[0] ?? ''
      const at = head.indexOf(': ')
      return {
        company: at > 0 ? head.slice(0, at) : head,
        role: at > 0 ? head.slice(at + 2) : '',
        place: parts[1] ?? '',
        url: entry?.url ?? '',
      }
    }

    /** Held means: a role still to send whose app_id starts with a held prefix. Never a reply or an interview. */
    function isHeld(step, held) {
      if (!step || step.state !== 'to_send') return false
      return (held ?? []).some((rule) => String(step.app_id ?? '').startsWith(rule.match))
    }

    /** The Waiting for you list: groups in order, empty ones left out, held roles folded and counted apart. */
    function waiting({ next, brief, held }) {
      const steps = next?.steps ?? []
      const groups = []
      const replies = steps.filter((s) => s.state === 'replied')
      if (replies.length) groups.push({ id: 'replies', title: 'Replies and interviews', items: replies })
      const inbox = (next?.inbox?.roles ?? []).map(inboxRole)
      if (inbox.length) groups.push({ id: 'inbox', title: 'New roles not scored', items: [{ kind: 'inbox', roles: inbox }] })
      const mail = brief?.mail?.to_decide ?? 0
      if (mail > 0) groups.push({ id: 'mail', title: 'Mail', items: [{ kind: 'mail', n: mail }] })
      const questions = brief?.questions ?? []
      if (questions.length) groups.push({ id: 'questions', title: 'Questions from the last handoff', items: questions })
      const toSend = steps.filter((s) => s.state === 'to_send')
      const heldSteps = toSend.filter((s) => isHeld(s, held))
      const open = toSend.filter((s) => !isHeld(s, held))
      if (open.length) groups.push({ id: 'to_send', title: 'Roles to send', items: open })
      const count = groups.reduce((n, g) => n + g.items.length, 0)
      return { groups, held: heldSteps, count }
    }

    /** The column's numbers, from the same reads. */
    function counts({ next, brief, people, held, today = null }) {
      const steps = next?.steps ?? []
      return {
        waiting: waiting({ next, brief, held }).count,
        today: today ? (today.consultations?.length ?? 0) + (today.more_total ?? 0) : 0,
        roles: brief?.roles?.total ?? 0,
        people: (people?.contacts ?? []).length,
        replies: steps.filter((s) => s.state === 'replied').length,
        // next leaves quiet waiting roles out of its steps (2026-12-01), so the total comes from its counts.
        sent_no_reply: next?.counts?.waiting ?? steps.filter((s) => s.state === 'waiting').length,
        on_hold: steps.filter((s) => isHeld(s, held)).length,
      }
    }

    function when(due) {
      if (!due) return ''
      const d = new Date(due)
      if (Number.isNaN(d.getTime())) return due
      const day = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
      return /T00:00(:00)?Z?$/.test(due) ? `by ${day}` : `${day}, ${String(due).slice(11, 16)}`
    }

    /** The host's page global, with defaults. The visible name is config, so a rename is one line. */
    function config() {
      const c = globalThis.__HAXJOBS_CONFIG__
      return {
        held: Array.isArray(c?.held) ? c.held : [],
        callKey: c?.callKey ?? null,
        appName: typeof c?.appName === 'string' && c.appName !== '' ? c.appName : 'App',
        workspace: typeof c?.workspace === 'string' && c.workspace !== '' ? c.workspace : null,
        brand: c?.brand && typeof c.brand === 'object' ? c.brand : {},
      }
    }

    /** The app's workspace (the campaign folder, or the sandbox copy in HaxjobsDev), or null. */
    function appWorkspace(items, path) {
      if (!path) return null
      return (items ?? []).find((w) => w?.path === path) ?? null
    }

    // The views, in the column's order. `later` names the plan that fills a view not built yet.
    // 017g S1: the column holds four places: Today (the home chat, not a page), Your search, You, Plan. The groups
    // fold; Hax at work has no row of its own and is reached from the live strip.
    const VIEWS = [
      { id: 'running', label: 'Hax at work', hidden: true },
      { group: 'Your search', fold: 'search', icon: 'roles' },
      { id: 'roles', label: 'Roles', in: 'search', icon: 'roles' },
      { id: 'replies', label: 'Replies and interviews', in: 'search', icon: 'replies' },
      { id: 'sent', label: 'Sent, no reply', in: 'search', icon: 'sent' },
      { id: 'people', label: 'People', in: 'search', icon: 'people' },
      { id: 'held', label: 'Bin', in: 'search', icon: 'held' },
      { group: 'You', fold: 'you', icon: 'writing' },
      { id: 'record', label: 'Your record', later: '017f', in: 'you', icon: 'writing' },
      { id: 'cvs', label: 'CVs', later: '017d', in: 'you', icon: 'cvs' },
      { id: 'plan', label: 'Plan', later: '017f', icon: 'sprint' },
    ]
    /** The places in the column, in order. */
    const places = () => ['Today', ...VIEWS.filter((v) => v.group || (v.id && !v.hidden && !v.in)).map((v) => v.group ?? v.label)]
    const viewKeys = () => [...PLACES.filter((p) => p.id !== 'talk').map((p) => KEY(p.id)), KEY('running')]

    /** The panel list's entries (Plugins, Automation tasks ...) as { id, label }, by order. */
    function systemEntries(entries) {
      return (entries ?? [])
        .map(({ options }) => ({ id: options?.id, order: options?.order ?? 0, label: typeof options?.label === 'function' ? options.label() : options?.label }))
        .filter((e) => typeof e.id === 'string' && e.id !== '')
        .sort((a, b) => a.order - b.order)
        .map(({ id, label }) => ({ id, label: typeof label === 'string' && label !== '' ? label : id }))
    }

    /** The chats with Hax: the app workspace's sessions, newest first, without blank or archived ones (017b S3). */
    function chatRows({ list, workspaces, statuses, workspace }) {
      const ws = appWorkspace(workspaces?.items, workspace)
      if (!ws) return []
      const archived = new Set(workspaces?.archivedSessionIds ?? [])
      const byId = list?.byId ?? {}
      const get = (id) => (typeof statuses?.get === 'function' ? statuses.get(id) : statuses?.[id])
      return (ws.sessionIds ?? [])
        .map((id) => byId[id])
        .filter((s) => s && !s.blank && !archived.has(s.id))
        .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
        .map((s) => {
          const st = get(s.id)
          const state = st?.pendingInteraction ? 'waiting' : (st?.running ?? s.running) ? 'running' : st?.completionUnread ? 'unread' : 'idle'
          return { id: s.id, title: (s.title ?? '').trim() || 'Untitled', state, updatedAt: s.updatedAt ?? 0, current: (s.retainedBy?.mainView ?? 0) > 0 }
        })
    }

    const STEPS_FIRST = 'List your steps with todo_write before you start, and keep the list current as you work.'

    /** The first message of a task started on an item. A draft: the owner reads it and sends it (017b S3). */
    function taskPrompt(item) {
      if (item?.kind === 'step' && item.s?.app_id) {
        return `Work on ${item.s.app_id}. hj next says: "${item.s.step}". ${STEPS_FIRST}`
      }
      if (item?.kind === 'inbox' && item.r) {
        const r = item.r
        return `A new role from the watch tower: ${r.company}, ${r.role}${r.place ? ` (${r.place})` : ''}, ${r.url}. Run fit on it and log the verdict. ${STEPS_FIRST}`
      }
      if (item?.kind === 'person' && item.p?.id) {
        const p = item.p
        return `Work on the contact ${p.id} (${p.name || p.id}${p.company ? `, ${p.company}` : ''}), at stage ${p.stage ?? 'unknown'}. Say what the next step with them is and prepare it. ${STEPS_FIRST}`
      }
      if (item?.kind === 'question' && item.q?.text) {
        return `From the last handoff: "${item.q.text}". ${STEPS_FIRST}`
      }
      return ''
    }

    // ---- 017b S5: the Running lanes ----

    const MAX_LANES = 6
    const DAY = 86400e3
    const RANK = { running: 0, waiting: 1 }

    /** The chats shown as lanes: running, waiting for the owner, or changed in the last day; running first, at most six. */
    function laneIds(rows, now = Date.now()) {
      return (rows ?? [])
        .filter((r) => r.state === 'running' || r.state === 'waiting' || now - (r.updatedAt ?? 0) < DAY)
        .sort((a, b) => (RANK[a.state] ?? 2) - (RANK[b.state] ?? 2) || (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
        .slice(0, MAX_LANES)
        .map((r) => r.id)
    }

    const FAILED = new Set(['error', 'failed', 'failure'])

    /** A step's state in its lane, and whether it starts open: the step at work, waiting or failed is open; done folds. */
    function stepState(step, live) {
      if (step?.status === 'completed') return { state: 'done', open: false }
      if (step?.status !== 'in_progress') return { state: 'todo', open: false }
      if (live?.waiting) return { state: 'waiting', open: true }
      if (live?.running) return { state: 'running', open: true }
      if (live?.ended && FAILED.has(live.ended.reason)) return { state: 'failed', open: true }
      return { state: 'stopped', open: true }
    }

    /** The task's own state, from its projection and the session's status. */
    function taskState(task, status) {
      if (status?.pendingInteraction) return 'waiting'
      if (task?.running || status?.running) return 'running'
      if (!task?.ended) return 'idle'
      if (FAILED.has(task.ended.reason)) return 'failed'
      return (task.steps ?? []).every((s) => s.status === 'completed') ? 'done' : 'stopped'
    }

    // ---- 017b S6: steering the steps not yet run ----

    /** The steps Hax has not started, in order: the part of a task the owner may change. */
    function pendingOf(steps) {
      return (steps ?? []).filter((s) => s.status === 'pending').map((s) => s.text)
    }

    /** One edit to a list of pending steps; a new list, the old one untouched. */
    function editSteps(list, edit) {
      const out = [...(list ?? [])]
      if (edit?.kind === 'remove' && edit.at >= 0 && edit.at < out.length) out.splice(edit.at, 1)
      if (edit?.kind === 'move') {
        const to = edit.at + edit.by
        if (edit.at >= 0 && edit.at < out.length && to >= 0 && to < out.length) [out[edit.at], out[to]] = [out[to], out[edit.at]]
      }
      if (edit?.kind === 'add') {
        const text = String(edit.text ?? '').trim()
        if (text) out.push(text)
      }
      return out
    }

    const norm = (t) => String(t ?? '').toLowerCase().replace(/\s+/g, ' ').replace(/[.\s]+$/, '').trim()
    const started = (steps) => (steps ?? []).filter((s) => s.status === 'completed' || s.status === 'in_progress')

    /** A proposal without the steps Hax has started since it was made: Hax moves on while the owner edits. */
    function openPart(steps, proposal) {
      const done = new Set(started(steps).map((s) => norm(s.text)))
      return (proposal ?? []).filter((t) => !done.has(norm(t)))
    }

    /** The message that steers Hax: the steps done or at work as they are, then the new list of steps not yet run. */
    function steerText(steps, list) {
      const kept = started(steps)
      const proposal = openPart(steps, list)
      const lines = ['The owner has changed the steps you have not started yet.']
      // One line per paragraph: the composer turns each line into a paragraph, so an empty line would be a gap.
      if (kept.length) {
        lines.push('Keep these as they are.')
        for (const s of kept) lines.push(`- ${s.text} (${s.status === 'completed' ? 'done' : 'in progress'})`)
      }
      if (proposal?.length) {
        lines.push(`${kept.length ? 'After those, do' : 'Do'} these steps, in this order, and drop any other step you had not started.`)
        proposal.forEach((t, i) => lines.push(`${i + 1}. ${t}`))
      } else {
        lines.push('There are no further steps: stop after the step in progress and drop the rest.')
      }
      lines.push('Update your to-do list with todo_write to match before you carry on.')
      return lines.join('\n')
    }

    /** Whether Hax's list now matches a proposal: its pending steps, or the step it just started plus its pending ones. */
    function proposalMatches(steps, proposal) {
      const want = (proposal ?? []).map(norm)
      const pending = pendingOf(steps).map(norm)
      const same = (a) => a.length === want.length && a.every((t, i) => t === want[i])
      if (same(pending)) return true
      const at = (steps ?? []).find((s) => s.status === 'in_progress')
      return at ? same([norm(at.text), ...pending]) : false
    }

    // ---- 017g S1: the home, a standing chat with Hax ----

    const HOME_KEY = 'haxjobs.home.v1'

    /** The home chat: the stored session while it is in the app's workspace and not archived; otherwise a new one is made. */
    function homeSession({ list, workspaces, workspace, stored }) {
      const ws = appWorkspace(workspaces?.items, workspace)
      const archived = new Set(workspaces?.archivedSessionIds ?? [])
      // 2026-12-07: a stored home that never had a message is an empty draft, not a home. One left from the HaxApp days
      // (its permission preset gone) could not be opened, and DSH's own new chat reused it, so Talk stayed blank.
      const ok = stored && ws && (ws.sessionIds ?? []).includes(stored) && !archived.has(stored) && list?.byId?.[stored] && !list.byId[stored].blank
      return ok ? { id: stored, make: false } : { id: null, make: true }
    }

    /** How soon a consultation needs the person: within 24 hours (or overdue) is now; a later date soon; no date later. */
    function urgency(c, now = new Date()) {
      const t = c?.due ? new Date(c.due).getTime() : NaN
      if (Number.isNaN(t)) return 'later'
      return t - now.getTime() < 86400e3 ? 'now' : 'soon'
    }

    const dayPart = (d) => (d.getHours() < 12 ? 'Morning' : d.getHours() < 18 ? 'Afternoon' : 'Evening')

    /** What the pins show: a greeting, the lead line, the pins in hj today's order with their urgency, and the rest. */
    function pinsView(t, now = new Date()) {
      const all = (t?.consultations?.length ?? 0) + (t?.more_total ?? 0)
      return {
        greeting: `${dayPart(now)}${t?.person ? `, ${t.person}` : ''}.`,
        lead: all ? `${all} thing${all > 1 ? 's' : ''} need${all > 1 ? '' : 's'} you.` : 'Nothing needs you right now.',
        pins: (t?.consultations ?? []).map((c) => ({ ...c, urgency: urgency(c, now) })),
        more: (t?.more ?? []).map((c) => ({ ...c, urgency: urgency(c, now) })),
      }
    }

    /** The folded pins' one line: the first thing that needs the person, with its time; null when nothing does. */
    function pinsFolded(v) {
      const c = v?.pins?.[0] ?? v?.more?.[0]
      if (!c) return null
      return `Next: ${c.title}${c.when ? `, ${c.when[0].toLowerCase()}${c.when.slice(1)}` : ''}`
    }

    /** The column's live line: the newest running chat, and how many more run; null when Hax is not working. */
    function liveStrip(rows) {
      const run = (rows ?? []).filter((r) => r.state === 'running')
      if (!run.length) return null
      return { id: run[0].id, text: `Hax is working: ${run[0].title}${run.length > 1 ? `, and ${run.length - 1} more` : ''}` }
    }

    // ---- 017g S2: the canvas ----

    /** Markdown as blocks to draw as React elements: headings, list items, paragraphs. Comments (claims tags) go. */
    function mdBlocks(text) {
      const out = []
      let para = []
      let table = null
      const flush = () => { if (para.length) { out.push({ t: 'p', text: para.join(' ') }); para = [] } table = null }
      for (const raw of String(text ?? '').replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
        const line = raw.trim()
        if (!line) { flush(); continue }
        if (line.startsWith('|')) {
          const cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim())
          if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue
          if (!table) { flush(); table = { t: 'table', rows: [] }; out.push(table) }
          table.rows.push(cells)
          continue
        }
        const h = /^(#{1,6})\s+(.*)$/.exec(line)
        const li = /^(?:[-*+]|\d+[.)])\s+(.*)$/.exec(line)
        // 017k: an indented line under a list item is that item wrapped, not a new paragraph.
        const last = out.at(-1)
        if (h) { flush(); out.push({ t: 'h', level: h[1].length, text: h[2].trim() }) }
        else if (li) { flush(); out.push({ t: 'li', text: li[1].trim() }) }
        else if (!para.length && last?.t === 'li' && /^\s+/.test(raw)) last.text = `${last.text} ${line}`
        else para.push(line)
      }
      flush()
      return out
    }

    /** The canvas shows one thing at a time; opening the thing on top again does nothing; back steps; close empties. */
    function canvasStack(stack, action) {
      if (action?.close) return []
      if (action?.back) return stack.slice(0, -1)
      if (action?.open) return stack.at(-1)?.app_id === action.open.app_id ? stack : [...stack, action.open]
      return stack
    }

    const PAPER_LEAD = {
      go_ahead: ['SEND.md', 'fit.md', 'cv.md', 'cover.md', 'answers.md', 'posting.md'],
      your_turn: ['interview.md', 'posting.md', 'fit.md'],
    }
    /** The papers in the order that answers what the pin asks: what goes out first for a go-ahead, notes for a meeting. */
    function paperOrder(kind, papers) {
      const lead = PAPER_LEAD[kind] ?? []
      const rank = (p) => { const i = lead.indexOf(p.name); return i < 0 ? lead.length : i }
      return [...(papers ?? [])].map((p, i) => [p, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([p]) => p)
    }

    // ---- 017g S3: cards in the thread ----

    /** The reply text of one turn: its assistant nodes' text blocks, in order. Reasoning and tools never count. */
    function turnText(nodes, turnNo) {
      return (Array.isArray(nodes) ? nodes : [])
        .filter((n) => n?.kind === 'assistant' && n.turn === turnNo)
        .flatMap((n) => (n.blocks ?? []).filter((b) => b?.kind === 'text' && b.text).map((b) => b.text))
        .join('\n\n')
    }

    /** Where a role is first named in the text: by its id (whole, not inside a longer id) or by its exact title. */
    function firstNamed(text, lower, appId, title) {
      let at = -1
      if (appId) {
        const m = new RegExp(`(?<![a-z0-9-])${appId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9-])`).exec(text)
        if (m) at = m.index
      }
      if (title) {
        const t = lower.indexOf(String(title).toLowerCase())
        if (t >= 0 && (at < 0 || t < at)) at = t
      }
      return at
    }

    /** The roles a reply names, as cards drawn from the search's own data: consultations first, then next steps. */
    function roleCards(text, campaignData) {
      if (!text) return []
      const lower = text.toLowerCase()
      const found = new Map()
      const consult = [...(campaignData?.today?.consultations ?? []), ...(campaignData?.today?.more ?? [])]
      for (const c of consult) {
        if (!c?.app_id || found.has(c.app_id)) continue
        const at = firstNamed(text, lower, c.app_id, c.title)
        if (at >= 0) found.set(c.app_id, { at, card: { ...c } })
      }
      for (const st of campaignData?.next?.steps ?? []) {
        if (!st?.app_id || found.has(st.app_id)) continue
        const at = firstNamed(text, lower, st.app_id, null)
        if (at >= 0) found.set(st.app_id, { at, card: { id: st.app_id, app_id: st.app_id, title: humanise(st.app_id), step: st.step, state: st.state } })
      }
      return [...found.values()].sort((a, b) => a.at - b.at).slice(0, 3).map((x) => x.card)
    }

    /** A next step in plain words: the system prefix ("APPLY:", "reply:") goes and the first letter is capital. */
    function humanStep(step) {
      const t = String(step ?? '').replace(/^[A-Za-z_]+:\s*/, '').trim()
      return t ? t[0].toUpperCase() + t.slice(1) : ''
    }

    // ---- Plan 021: the first session's screen ----
    const OB_GROUP = { person: 'You', preference: 'What you will take', experience: 'Work', education: 'Education', project: 'Projects', achievement: 'What you did', skill: 'Skills', view: 'Your view', gap: 'Gaps' }

    /** Whether the app should show the first session in place of Today. */
    const onboardingOpen = (data) => Boolean(data && data.onboarding && data.onboarding.state && data.onboarding.state !== 'done')

    /** The first-session payload as the screen draws it: the stepper, the questions, the model by group, the later list. */
    function onboardingScreen(v) {
      if (!v || typeof v !== 'object' || !v.state) return null
      const steps = (v.stepper ?? []).map((x) => ({ id: x.id, label: x.label, state: x.current ? 'current' : x.past ? 'past' : 'next' }))
      const questions = (v.questions ?? []).map((q) => ({ n: q.n, about: q.about, line: q.line, question: q.question ?? null, answered: q.open === false }))
      const items = (v.model?.items ?? []).map((x) => ({ id: x.id, type: x.type, title: x.title, line: x.line ?? null, origin: x.origin_label ?? null, asking: x.asking === true }))
      const order = ['person', 'preference', 'experience', 'education', 'project', 'achievement', 'skill', 'view', 'gap']
      const groups = order.map((type) => ({ type, label: OB_GROUP[type] ?? type, items: items.filter((x) => x.type === type) })).filter((g) => g.items.length)
      return {
        state: v.state, label: v.label ?? null, step: v.step?.step ?? null, tool: v.step?.tool ?? null,
        asked: v.questions_asked ?? 0, of: v.of_about ?? 6, revision: v.model?.revision ?? 0,
        steps, questions, items, groups,
        notes: v.notes ?? [], gaps: v.gaps ?? [], documents: v.documents ?? [], profiles: v.profiles ?? [], scored: v.scored ?? 0,
      }
    }

    const shape = { onboardingOpen, onboardingScreen, onboardingPane: () => OnboardingPane, pinsFolded, humanStep, turnText, roleCards, mdBlocks, canvasStack, paperOrder, humanise, inboxRole, isHeld, waiting, counts, when, config, viewKeys, systemEntries, appWorkspace, chatRows, taskPrompt, laneIds, stepState, taskState, pendingOf, editSteps, openPart, steerText, proposalMatches, homeSession, urgency, pinsView, liveStrip, places, openCount, roleName, reportText, shortStep, hjSay, eventWords, receiptLines, parseRoleIds, parseChoice, standsLine, pathWords, hjTools: () => Object.keys(HJ_WORDS) }

    // ---- stores: getSnapshot / subscribe sources, turned into hooks by the slot renderer ----

    function createStore(initial) {
      let value = initial
      const listeners = new Set()
      return {
        getSnapshot: () => value,
        subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn) },
        set: (next) => { value = next; for (const fn of [...listeners]) fn() },
      }
    }

    const campaign = createStore({ loading: true })
    // 017b S6: the owner's proposed steps per chat, { [sessionId]: { list, sent } }. Kept here, not in the lane, so a
    // proposal survives leaving Running for the chat and coming back.
    const proposals = createStore({})

    // 017g S2: what the canvas beside the chat shows, a stack: one view at a time and a back step.
    const CANVAS = 'haxjobs-canvas'
    // Kept in this browser's storage, as DSH keeps the tab open across a reload; lost storage only means an empty canvas.
    const CANVAS_KEY = 'haxjobs.canvas.v1'
    const savedCanvas = () => {
      try { const v = JSON.parse(globalThis.localStorage?.getItem(CANVAS_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => x && typeof x.app_id === 'string') : [] } catch { return [] }
    }
    const canvas = createStore(savedCanvas())
    const stepCanvas = (action) => {
      canvas.set(canvasStack(canvas.getSnapshot(), action))
      try { globalThis.localStorage?.setItem(CANVAS_KEY, JSON.stringify(canvas.getSnapshot())) } catch {}
    }
    let rightPanel = null
    let warnedNoPanel = false
    // What opened the canvas, so closing it gives focus back to the thread.
    let opener = null
    const returnFocus = () => setTimeout(() => { if (opener?.isConnected) opener.focus(); opener = null }, 0)
    const isRoleId = (id) => typeof id === 'string' && /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(id)
    /** Shows a role's papers in DSH's right panel, beside the chat. False when the panel service is not there. */
    function openCanvas(item) {
      if (!isRoleId(item?.app_id)) return false
      if (!rightPanel) {
        if (!warnedNoPanel) { warnedNoPanel = true; console.warn('haxjobs-shell: the right panel is not ready, so the canvas cannot open') }
        return false
      }
      opener = typeof document === 'undefined' ? null : document.activeElement
      stepCanvas({ open: item })
      try { rightPanel.openTab(CANVAS, { revealIfOpened: true }) } catch (error) { console.warn('haxjobs-shell: could not open the canvas', error); return false }
      return true
    }
    function propose(sessionId, list, sent = false) {
      const next = { ...proposals.getSnapshot() }
      if (list === null) delete next[sessionId]
      else next[sessionId] = { list, sent }
      proposals.set(next)
    }

    async function read(q) {
      const res = await globalThis.fetch(`/haxjobs/read?q=${encodeURIComponent(q)}`, { headers: { accept: 'application/json' } })
      const body = await res.json()
      if (!body.ok) throw new Error(body.error || `read ${q} failed`)
      return body.data
    }

    async function refresh() {
      if (typeof globalThis.fetch !== 'function') return
      const before = campaign.getSnapshot()
      campaign.set({ ...before, loading: true })
      try {
        const [brief, next, people, today, model, roles, documents, profiles, saves, holds, profileView, bank, accounts, modelling] = await Promise.all([
          read('brief'), read('next'), read('people'), read('today').catch(() => null), read('model').catch(() => null),
          read('roles').catch(() => null), read('documents').catch(() => null),
          read('profiles').catch(() => null), read('saves').catch(() => null), read('holds').catch(() => null), read('profile').catch(() => null), read('bank').catch(() => null), read('accounts').catch(() => null), read('modelling').catch(() => null),
        ])
        // Plan 029 C3: only a person still being onboarded needs the first-session read; asking for it when it is done
        // is a 500 on the sandbox and a red line in the console for nothing.
        const onboarding = brief?.onboarding && brief.onboarding.state !== 'done' ? await read('onboarding').catch(() => null) : null
        campaign.set({ brief, next, people, today, model, roles, documents, onboarding, profiles, saves, holds, profileView, bank, accounts, modelling, at: new Date() })
      } catch (error) {
        campaign.set({ ...before, loading: false, error: String(error?.message || error) })
      }
    }

    // Set in apply.
    let toChat = () => {}
    // The workspace and navigation services, once they exist (017b S2, S3).
    let workspaceService = null
    let navigation = null
    const appWorkspaceId = () => appWorkspace(workspaceService?.list?.getSnapshot()?.items, config().workspace)?.workspaceId ?? null
    /** A new chat in the app's workspace, in Hax mode; with a prompt, the prompt is put in the composer as a draft. */
    function startTask(prompt) {
      const id = appWorkspaceId()
      if (!navigation || !id) { console.warn('haxjobs-shell: the workspace is not ready yet'); return false }
      navigation.startSession(id, prompt ? { prompt, whenDraftExists: 'replace', agentPreset: 'hax' } : { agentPreset: 'hax' })
      return true
    }
    const newTask = () => startTask(null)
    const ask = (item) => startTask(taskPrompt(item))
    const openChat = (sessionId) => navigation?.openSession(sessionId)

    // 017g S1: the home chat's id lives in this browser's storage; lost storage only means a new home chat.
    const stash = {
      get: () => { try { return globalThis.localStorage?.getItem(HOME_KEY) ?? null } catch { return null } },
      set: (id) => { try { if (id) globalThis.localStorage?.setItem(HOME_KEY, id); else globalThis.localStorage?.removeItem(HOME_KEY) } catch {} homeStore.set(id ?? null) },
    }
    // The pins listen to this, so a home made at start shows them at once, not after a reload (2026-12-03).
    const homeStore = createStore(stash.get())
    let sessionList = null
    const homeId = () => stash.get()
    /** Whether the services the home needs have loaded. */
    // Both lists must be 'ready': on a reload the session list is 'pending' with nothing in it, and reading it then
    // would lose the home.
    const homeReady = () => Boolean(navigation && appWorkspaceId() && sessionList?.getSnapshot()?.phase === 'ready'
      && workspaceService?.list?.getSnapshot()?.phase === 'ready')
    /** Opens the home chat, making it when there is none. False when the services are not ready yet. */
    function openHome() {
      if (!homeReady()) return false
      const r = homeSession({ list: sessionList.getSnapshot(), workspaces: workspaceService.list.getSnapshot(), workspace: config().workspace, stored: stash.get() })
      if (!r.make) { navigation.openSession(r.id); return true }
      // No home yet: the empty chat with our composer, whose first message makes the home through /haxjobs/answer (in
      // the app's workspace, under its permission, with the model). No DSH blank draft, which it would reuse.
      if (stash.get()) stash.set(null)
      if (typeof navigation.clearMain === 'function') { navigation.clearMain(); return true }
      const before = navigation.mainReference?.sessionId
      navigation.startSession(appWorkspaceId(), { agentPreset: 'hax' })
      // startSession returns nothing; the new chat is the main view's session once it has switched away from the
      // one shown before.
      let tries = 30
      const learn = () => {
        const id = navigation?.mainReference?.sessionId
        if (id && id !== before) stash.set(id)
        else if (--tries > 0) setTimeout(learn, 100)
      }
      learn()
      return true
    }
    const isHome = (sessionId) => Boolean(sessionId) && sessionId === homeId()
    /** Plan 020 slice 5: a fresh home chat. The old one stays in DSH's history; pins and answers go to the new one. */
    function newHome() {
      if (!homeReady()) return false
      stash.set(null)
      return openHome()
    }

    // 017g S1: answering a pin sends the answer into the home chat as the person's own message (owner approved the
    // design 2026-12-02). Each pin sends once, so a second press does nothing.
    const answered = new Set()
    function answerPin(input, pinId, text) {
      if (!input || answered.has(pinId)) return false
      answered.add(pinId)
      input.setDraft(text); input.submit()
      return true
    }

    // ---- look ----

    // Dark by default (owner, 2026-12-01), the palette of plans/017-today-sample.html: ink on night navy, brass only for real deadlines.
    // 017i S1: the Register palette, shared by the app's own screens and the chat surfaces the old pieces draw. The old
    // names (--bg, --text ...) stay so the composer, the lanes and the sheets take the same colours in one change.
    const TOKENS = `--bg:var(--hj-bg);--side:var(--hj-sunk);--panel:var(--hj-paper);--panel-2:var(--hj-sunk);--hover:var(--hj-accent-soft);--active:var(--hj-paper);--line:var(--hj-line);--line-2:var(--hj-line2);--text:var(--hj-ink);--text-2:var(--hj-ink2);--text-3:var(--hj-ink3);--accent:var(--hj-accent);--on-accent:var(--hj-on-accent);--wait:var(--hj-due);--wait-soft:var(--hj-accent-soft);--done:var(--hj-ok);--ok:var(--hj-ok);--err:var(--hj-err);--mono:ui-monospace,SFMono-Regular,Menlo,monospace;--font:'Segoe UI',system-ui,-apple-system,sans-serif;--serif:'Iowan Old Style','Palatino Linotype',Palatino,'Book Antiqua',Georgia,serif;--paper:var(--hj-paper-solid);--paper-ink:var(--hj-ink);--paper-muted:var(--hj-ink2);--brass-soft:var(--hj-accent-soft);--focus:var(--hj-focus);`

    const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible+Next:wght@400;500;700&display=swap');
.hxa,.hxa-col{${TOKENS}color:var(--text);font-family:var(--font);font-size:13px;line-height:1.45;-webkit-font-smoothing:antialiased}
.hxa,.hxa-col,.hxa *,.hxa-col *{box-sizing:border-box}
.hxa-col{width:100%;height:100%;display:flex;flex-direction:column;background:var(--side);border-right:1px solid var(--line);padding:10px 8px 8px;overflow:hidden}
.hxa-col .head{display:flex;align-items:center;gap:8px;height:44px;padding:0 6px;flex:none}
.hxa-col .logo{width:20px;height:20px;border-radius:5px;background:var(--accent);color:var(--on-accent);display:grid;place-items:center;font-weight:600;font-size:11px;flex:none}
.hxa-col .name{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hxa-col .icon-btn{all:unset;margin-left:auto;width:44px;height:44px;display:grid;place-items:center;border-radius:6px;color:var(--text-3);cursor:pointer}
.hxa-col .icon-btn:hover{background:var(--hover);color:var(--text)}
.hxa-col .icon-btn:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.hxa-col .cmd{display:flex;align-items:center;gap:8px;margin:6px 2px 10px;height:30px;padding:0 8px;border:1px solid var(--line-2);border-radius:6px;color:var(--text-3);flex:none}
.hxa-col .scroll{flex:1;min-height:0;overflow-y:auto;margin:0 -8px;padding:0 8px}
.hxa-col .grp{margin:14px 8px 4px;font-size:11.5px;color:var(--text-3);display:flex;align-items:center;gap:6px}
.hxa-col .row{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:0 10px;border-radius:8px;color:var(--text-2);cursor:pointer;white-space:nowrap;font-size:15px}
.hxa-col .row:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.hxa-col .row.sub{padding-left:34px;font-size:14.5px}
.hxa-col .row.sub svg{display:none}
.hxa-col .grp-row{color:var(--text)}
.hxa-col .chev{margin-left:auto;display:grid;transition:transform .15s}
.hxa-col .chev.open{transform:rotate(90deg)}
.hxa-col .dot{margin-left:auto;width:9px;height:9px;border-radius:5px;background:var(--wait);flex:none}
.hxa-col .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.hxa-col .strip .row.live{color:var(--text);font-size:14px}
.hxa-col .strip .row.live .lbl{white-space:normal;line-height:1.3;padding:6px 0}
@media (prefers-reduced-motion:reduce){.hxa-col .chev{transition:none}}
.hxa-col .row:hover{background:var(--hover);color:var(--text)}
.hxa-col .row[disabled]{opacity:.5;cursor:default}
.hxa-col .row.on{background:var(--active);color:var(--text)}
.hxa-col .row svg{flex:none;color:var(--text-3)}
.hxa-col .row.on svg{color:var(--text)}
.hxa-col .row .lbl{overflow:hidden;text-overflow:ellipsis}
.hxa-col .n{margin-left:auto;font-size:12px;color:var(--text-3)}
.hxa-col .n.wait{color:var(--wait)}
.hxa-col .later{margin-left:auto;font:10.5px var(--mono);color:var(--text-3)}
.hxa-col .new{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:8px;margin:6px 2px 10px;height:30px;padding:0 8px;border:1px solid var(--line-2);border-radius:6px;color:var(--text-2);cursor:pointer;flex:none}
.hxa-col .new:hover{background:var(--hover);color:var(--text)}
.hxa-col .new[disabled]{opacity:.5;cursor:default}
.hxa-col .st{width:7px;height:7px;border-radius:4px;flex:none;background:var(--text-3);opacity:.6}
.hxa-col .st.running{background:var(--accent);opacity:1}
.hxa-col .st.waiting{background:var(--wait);opacity:1}
.hxa-col .st.unread{background:var(--done);opacity:1}
.hxa-col .chat .ago{margin-left:auto;font-size:11.5px;color:var(--text-3)}
.hxa-col .more{all:unset;cursor:pointer;margin:2px 8px;font-size:12px;color:var(--text-3)}
.hxa-col .more:hover{color:var(--text)}
.hxa-col .bottom{flex:none;border-top:1px solid var(--line);margin:8px -8px 0;padding:8px 8px 0}
.hxa-col .foot{padding:6px 8px 0;color:var(--text-3);font-size:11.5px;line-height:1.5}
.hxa-col.rail{padding:10px 6px 8px;align-items:center}
.hxa-col.rail .row{width:40px;height:34px;justify-content:center;padding:0;position:relative}
.hxa-col.rail .dot{position:absolute;top:7px;right:8px;width:6px;height:6px;border-radius:3px;background:var(--wait)}
.hxa-col.rail .head{padding:0;justify-content:center}
.hxa-col kbd,.hxa kbd{margin-left:auto;font:500 10.5px var(--mono);color:var(--text-3);border:1px solid var(--line-2);border-bottom-width:2px;border-radius:4px;padding:0 4px;background:var(--panel)}
.hxa{position:relative;width:100%;height:100%;min-height:0;display:flex;flex-direction:column;background:var(--bg);overflow:hidden}
.hxa .top{height:48px;flex:none;display:flex;align-items:center;gap:12px;padding:0 20px;border-bottom:1px solid var(--line)}
.hxa .top h1{font-size:13.5px;font-weight:600;margin:0}
.hxa .top .sub{color:var(--text-3)}
.hxa .top .at{margin-left:auto;color:var(--text-3);font-size:12px}
.hxa .top .icon-btn{all:unset;width:26px;height:26px;display:grid;place-items:center;border-radius:6px;color:var(--text-3);cursor:pointer}
.hxa .top .icon-btn:hover{background:var(--hover);color:var(--text)}
.hxa .list{flex:1;overflow-y:auto;padding:16px 20px 48px}
.hxa .wrap{max-width:820px}
.hxa .sec{display:flex;gap:8px;margin:20px 2px 8px;font-size:12px;color:var(--text-3)}
.hxa .sec:first-child{margin-top:2px}
.hxa .card{background:var(--panel);border:1px solid var(--line);border-radius:8px;margin-bottom:6px;padding:11px 14px}
.hxa .card.wait{border-color:color-mix(in srgb,var(--wait) 38%,transparent)}
.hxa .crow{display:flex;gap:10px;align-items:flex-start}
.hxa .kind{font-size:11.5px;color:var(--text-3);margin-bottom:2px}
.hxa .title{font-weight:600;font-size:13.5px}
.hxa .line{color:var(--text-2);margin-top:3px}
.hxa .when{margin-left:auto;flex:none;font-size:11.5px;padding:1px 8px;border-radius:10px;background:var(--panel-2);color:var(--text-2);white-space:nowrap}
.hxa .card.wait .when{background:var(--wait-soft);color:var(--wait)}
.hxa .rows{margin:6px 0 0;padding:0;list-style:none}
.hxa .rows li{display:flex;gap:10px;padding:5px 0;border-top:1px solid var(--line);font-size:12.5px;color:var(--text-2)}
.hxa .rows li:first-child{border-top:none}
.hxa .rows li b{color:var(--text);font-weight:500}
.hxa .rows li .r{margin-left:auto;color:var(--text-3)}
.hxa .held{display:flex;gap:10px;padding:10px 14px;border:1px dashed var(--line-2);border-radius:8px;color:var(--text-3);font-size:12.5px;margin-top:18px}
.hxa .held b{color:var(--text-2);font-weight:500}
.hxa .ask{all:unset;cursor:pointer;flex:none;font-size:12px;padding:2px 8px;border:1px solid var(--line-2);border-radius:6px;color:var(--text-2);opacity:0}
.hxa .card:hover .ask,.hxa .rows li:hover .ask,.hxa .ask:focus-visible{opacity:1}
.hxa .ask:hover{background:var(--hover);color:var(--text)}
.hxa .empty{color:var(--text-3);padding:24px 2px}
.hxa .err{color:var(--err);padding:24px 2px}
`

    const LANE_CSS = `
.hxa .lanes{flex:1;min-height:0;display:flex;gap:10px;padding:14px 16px 16px;overflow-x:auto;outline:none}
.hxa .lane{flex:1 1 0;min-width:240px;display:flex;flex-direction:column;min-height:0;background:var(--panel);border:1px solid var(--line);border-radius:8px;transition:flex-grow .15s}
.hxa .lane.focus{flex-grow:2;min-width:min(420px,60%);border-color:var(--line-2)}
.hxa .lane.wait{border-color:color-mix(in srgb,var(--wait) 45%,transparent)}
.hxa .lane.folded{flex:0 0 220px;min-width:180px}
.hxa .lane .lh{display:flex;gap:8px;align-items:flex-start;padding:10px 12px 8px;border-bottom:1px solid var(--line);cursor:pointer}
.hxa .lane .lh .num{font:500 10.5px var(--mono);color:var(--text-3);margin-top:2px}
.hxa .lane .lh .t{font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.hxa .lane .lh .it{font-size:11.5px;color:var(--text-3);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hxa .lane .open{all:unset;cursor:pointer;margin-left:auto;flex:none;font-size:12px;padding:2px 8px;border:1px solid var(--line-2);border-radius:6px;color:var(--text-2)}
.hxa .lane .open:hover{background:var(--hover);color:var(--text)}
.hxa .lane .now{padding:6px 12px;font:11.5px var(--mono);color:var(--text-2);border-bottom:1px solid var(--line);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hxa .lane .now b{color:var(--accent);font-weight:500}
.hxa .lane .steps{flex:1;min-height:0;overflow-y:auto;padding:6px 6px 10px}
.hxa .lane .step{border-radius:6px}
.hxa .lane .sh{all:unset;box-sizing:border-box;display:flex;gap:8px;align-items:flex-start;width:100%;padding:5px 6px;border-radius:6px;cursor:pointer;color:var(--text-2)}
.hxa .lane .sh:hover{background:var(--hover);color:var(--text)}
.hxa .lane .sh .n{margin-left:auto;font-size:11px;color:var(--text-3);flex:none}
.hxa .lane .mk{width:14px;height:14px;flex:none;margin-top:2px;border-radius:7px;border:1.5px solid var(--text-3)}
.hxa .lane .running .mk{border-color:var(--accent);border-right-color:transparent;animation:hxa-spin 1s linear infinite}
.hxa .lane .done .mk{background:var(--ok);border-color:var(--ok)}
.hxa .lane .waiting .mk{border-color:var(--wait);background:var(--wait-soft)}
.hxa .lane .failed .mk{border-color:var(--err);background:color-mix(in srgb,var(--err) 20%,transparent)}
.hxa .lane .stopped .mk{border-style:dashed}
.hxa .lane .done .sh{color:var(--text-3)}
.hxa .lane .running .sh,.hxa .lane .waiting .sh,.hxa .lane .failed .sh{color:var(--text)}
.hxa .lane .acts{margin:0 0 4px 28px;padding:0;list-style:none;font:11.5px var(--mono);color:var(--text-3)}
.hxa .lane .acts li{padding:1px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hxa .lane .acts li b{color:var(--text-2);font-weight:500;margin-right:6px}
.hxa .lane .acts li.bad{color:var(--err)}
.hxa .lane .acts li.bad b{color:var(--err)}
.hxa .lane .quiet{padding:10px 12px;color:var(--text-3);font-size:12px}
.hxa .lane .st{width:7px;height:7px;border-radius:4px;flex:none;margin-top:6px;background:var(--text-3);opacity:.6}
.hxa .lane .st.running{background:var(--accent);opacity:1}
.hxa .lane .st.waiting{background:var(--wait);opacity:1}
.hxa .lane .st.failed{background:var(--err);opacity:1}
.hxa .lane .st.done{background:var(--ok);opacity:1}
.hxa .keys{margin-left:12px;color:var(--text-3);font-size:11.5px;display:flex;gap:4px;align-items:center}
.hxa .keys kbd{margin-left:6px}
.hxa .lane .ed{margin-left:auto;display:flex;gap:2px;flex:none;opacity:.45}
.hxa .lane .step:hover .ed,.hxa .lane .ed:focus-within{opacity:1}
.hxa .lane .ed button{all:unset;cursor:pointer;width:20px;height:20px;display:grid;place-items:center;border-radius:4px;color:var(--text-3);font-size:12px}
.hxa .lane .ed button:hover{background:var(--hover);color:var(--text)}
.hxa .lane .ed button[disabled]{opacity:.3;cursor:default}
.hxa .lane .prop{margin:6px 0 0;border:1px dashed var(--line-2);border-radius:6px;padding:4px 0 6px}
.hxa .lane .prop .ph{display:flex;gap:6px;align-items:center;padding:2px 8px 4px;font-size:11.5px;color:var(--text-3)}
.hxa .lane .prop .ph button{all:unset;cursor:pointer;font-size:12px;padding:2px 8px;border:1px solid var(--line-2);border-radius:6px;color:var(--text-2)}
.hxa .lane .prop .ph button.go{margin-left:auto;background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.hxa .lane .prop .ph button:hover{filter:brightness(1.15)}
.hxa .lane .prop .ph .sent{margin-left:auto;color:var(--accent)}
.hxa .lane .addst{display:flex;gap:6px;padding:4px 6px 0 28px}
.hxa .lane .addst input{flex:1;min-width:0;background:transparent;border:1px solid var(--line-2);border-radius:6px;padding:3px 8px;color:var(--text);font:inherit;font-size:12.5px;outline:none}
.hxa .lane .addst input:focus{border-color:var(--accent)}
@keyframes hxa-spin{to{transform:rotate(360deg)}}
`

    // 24px line icons, drawn here so no Harness package is loaded as a module (dsh-doc practices, UI).
    const ICONS = {
      waiting: 'M4 13h4l2 3h4l2-3h4M4 13l2-8h12l2 8v6H4z',
      running: 'M5 4h4v16H5zM15 4h4v16h-4z',
      stale: 'M12 4a8 8 0 100 16a8 8 0 100-16M12 8v4l3 2',
      roles: 'M4 8h16v11H4zM9 8V5h6v3',
      people: 'M9 5a3 3 0 100 6a3 3 0 100-6M3 19c1-3 3-5 6-5s5 2 6 5M16 5a3 3 0 010 6M18 14c2 1 3 3 3 5',
      writing: 'M4 20h4L19 9l-4-4L4 16z',
      cvs: 'M6 3h8l4 4v14H6zM14 3v4h4',
      sprint: 'M5 21V4M5 4h11l-2 4 2 4H5',
      replies: 'M10 8l-6 5 6 5M4 13h10a6 6 0 016 6',
      sent: 'M4 12l16-8-6 16-3-7z',
      held: 'M8 5v14M16 5v14',
      chat: 'M4 5h16v11H9l-5 4z',
      system: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
      fold: 'M4 4h16v16H4zM9 4v16',
      refresh: 'M20 11a8 8 0 10-2 6M20 4v7h-7',
      chevron: 'M9 6l6 6-6 6',
      plus: 'M12 5v14M5 12h14',
    }
    function Icon({ name, size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: ICONS[name] ?? ICONS.system }))
    }

    // Today (haxjobs/PRODUCT_DESIGN.md draft 3): the agent's consultations, then its report. Short on purpose (owner,
    // 2026-12-01: "less text wall please"): a deadline, a kind, a title, one line of why, the answers.
    const TODAY_CSS = `
.hxa .today{max-width:720px;margin:0 auto;padding:8px 4px 40px}
.hxa .today .hi{font-size:26px;font-weight:700;letter-spacing:-.01em;margin:8px 0 2px}
.hxa .today .lead{font-size:16px;color:var(--text-2);margin:0 0 22px}
.hxa .today .sheet{background:var(--panel);border:1px solid var(--line);border-radius:14px;overflow:hidden}
.hxa .today .c{display:grid;grid-template-columns:104px 1fr;gap:16px;padding:16px 20px;border-top:1px solid var(--line)}
.hxa .today .c:first-child{border-top:0}
.hxa .today .c .when{all:unset;display:block;font-size:13px;color:var(--text-3);padding-top:2px;line-height:1.35}
.hxa .today .c .when.soon{color:var(--wait);font-weight:700}
.hxa .today .c .k{font-size:12.5px;font-weight:700;color:var(--text-2)}
.hxa .today .c .k.ready{color:var(--wait)}
.hxa .today .c .t{font-size:16px;font-weight:700;margin:1px 0 3px;line-height:1.3}
.hxa .today .c .w{font-size:14px;color:var(--text-2);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;max-width:38em}
.hxa .today .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.hxa .today .b{all:unset;box-sizing:border-box;cursor:pointer;font-size:14px;font-weight:500;padding:8px 14px;min-height:36px;border-radius:9px}
.hxa .today .b.p{background:var(--accent);color:var(--on-accent)}
.hxa .today .b.s{background:var(--panel-2);color:var(--text)}
.hxa .today .b.q{color:var(--text-3);text-decoration:underline;text-underline-offset:3px;padding:8px 6px}
.hxa .today .b:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.hxa .today .c.done .t,.hxa .today .c.done .w{opacity:.5}
.hxa .today .d{margin-top:8px;font-size:14px;color:var(--ok);font-weight:500}
.hxa .today .c.late .when{color:var(--text-3)}
.hxa .today .fold{all:unset;cursor:pointer;display:flex;align-items:center;gap:8px;margin:12px 4px;font-size:14px;font-weight:500;color:var(--text)}
.hxa .today .fold::before{content:'';width:7px;height:7px;border-right:2px solid var(--text-3);border-bottom:2px solid var(--text-3);transform:rotate(-45deg);transition:transform .2s}
.hxa .today .fold[aria-expanded="true"]::before{transform:rotate(45deg)}
.hxa .today .rep{margin:34px 4px 0}
.hxa .today .rep h2{font-size:15px;margin:0 0 10px}
.hxa .today .rep ul{list-style:none;margin:0;padding:0}
.hxa .today .rep li{display:flex;gap:12px;padding:7px 0;border-top:1px solid var(--line);font-size:14px;color:var(--text-2)}
.hxa .today .rep li:first-child{border-top:0}
.hxa .today .rep li b{color:var(--text);min-width:2.2em;font-weight:700}
.hxa .today .stand{margin:22px 4px 0;font-size:13px;color:var(--text-3)}
@media (max-width:640px){.hxa .today .c{grid-template-columns:1fr;gap:4px;padding:16px}}
@media (prefers-reduced-motion:reduce){.hxa .today .fold::before{transition:none}}
`

    // 017g S1: the pins. Urgency is said in words and shown by order, never by colour alone; 44 px targets.
    const PINS_CSS = `
.hxa-pins{${TOKENS}color:var(--text);font-family:var(--font);font-size:15px;line-height:1.45;box-sizing:border-box;width:100%;max-height:max(88px,min(56vh,calc(100vh - 300px)));overflow-y:auto;padding:4px 8px 10px;margin-bottom:6px}
.hxa-pins *{box-sizing:border-box}
.hxa-pins .fl{display:flex;align-items:center;justify-content:space-between;gap:12px}
.hxa-pins .ft{min-width:0}
.hxa-pins.folded{padding-bottom:6px;flex-shrink:0;max-height:none;overflow:visible}
.hxa-pins.folded .hi{font-size:16px;margin:2px 0 0}
.hxa-pins.folded .lead{margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hxa-pins .fl .b{flex-shrink:0}
.hxa-pins .hi{font-size:22px;font-weight:700;letter-spacing:-.01em;margin:4px 0 0}
.hxa-pins .lead{font-size:15px;color:var(--text-2);margin:2px 0 12px}
.hxa-pins .list{display:flex;flex-direction:column;gap:8px}
.hxa-pins .pin{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 16px;outline:none}
.hxa-pins .pin.now{border-color:var(--wait);border-left-width:4px}
.hxa-pins .pin:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.hxa-pins .pk{display:flex;flex-wrap:wrap;gap:10px;font-size:13.5px;color:var(--text-2)}
.hxa-pins .pin.now .pw{color:var(--wait);font-weight:700}
.hxa-pins .kl{font-weight:700}
.hxa-pins .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.hxa-pins .pt{font-size:16px;font-weight:700;margin:2px 0;line-height:1.3}
.hxa-pins .py{font-size:14.5px;color:var(--text-2);max-width:42em}
.hxa-pins .pa{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.hxa-pins .b{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;font-size:15px;font-weight:500;padding:0 16px;min-height:44px;min-width:44px;border-radius:10px;background:var(--panel-2);color:var(--text)}
.hxa-pins .b.p{background:var(--accent);color:var(--on-accent)}
.hxa-pins .b:hover{filter:brightness(1.1)}
.hxa-pins .b:focus-visible,.hxa-pins .fold:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.hxa-pins .pin.done .pt,.hxa-pins .pin.done .py{opacity:.6}
.hxa-pins .pd{margin-top:8px;font-size:14.5px;color:var(--ok);font-weight:500}
.hxa-pins .fold{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:8px;min-height:44px;margin:6px 2px 0;font-size:15px;font-weight:500;color:var(--text)}
.hxa-pins .fold::before{content:'';width:7px;height:7px;border-right:2px solid var(--text-3);border-bottom:2px solid var(--text-3);transform:rotate(-45deg);transition:transform .2s}
.hxa-pins .fold[aria-expanded="true"]::before{transform:rotate(45deg)}
@media (prefers-reduced-motion:reduce){.hxa-pins .fold::before{transition:none}}
`

    // 017g S2: the pin's quiet "Look at it", and the canvas beside the chat.
    const CANVAS_CSS = `
.hxa-pins .b.look{background:none;padding:0 4px;margin:6px 0 -4px -4px;color:var(--accent);text-decoration:underline;text-underline-offset:3px}
.hxa-canvas{${TOKENS}color:var(--text);background:var(--bg);font-family:var(--font);font-size:15px;line-height:1.55;box-sizing:border-box;height:100%;overflow-y:auto;padding:16px 20px 32px}
.hxa-canvas *{box-sizing:border-box}
.hxa-canvas .top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:12px}
.hxa-canvas .ct:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.hxa-canvas .ct{font-size:19px;font-weight:700;line-height:1.3;margin:8px 0 0}
.hxa-canvas .acts{display:flex;gap:8px;flex-shrink:0}
.hxa-canvas .b{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;font-size:15px;font-weight:500;padding:0 14px;min-height:44px;min-width:44px;border-radius:10px;background:var(--panel-2);color:var(--text)}
.hxa-canvas .b:hover{filter:brightness(1.1)}
.hxa-canvas .b:focus-visible,.hxa-canvas .sheet:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.hxa-canvas .papers{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px}
.hxa-canvas .papers .b[aria-pressed="true"]{background:var(--accent);color:var(--on-accent);font-weight:700}
.hxa-canvas .sheet{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:14px 18px;outline:none}
.hxa-canvas .paper{max-width:40em}
.hxa-canvas .paper h3{font-size:17px;margin:14px 0 4px}.hxa-canvas .paper h4,.hxa-canvas .paper h5,.hxa-canvas .paper h6{font-size:15.5px;margin:12px 0 4px}
.hxa-canvas .paper p{margin:0 0 10px}.hxa-canvas .paper ul{margin:0 0 10px;padding-left:20px}.hxa-canvas .paper li{margin:2px 0}
.hxa-canvas .quiet{color:var(--text-2)}
.hxa-canvas code{font-family:var(--mono);font-size:13.5px;background:var(--panel-2);border-radius:4px;padding:0 4px;overflow-wrap:anywhere}
.hxa-canvas .tw{overflow-x:auto;margin:0 0 12px}.hxa-canvas .tw:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.hxa-canvas table{border-collapse:collapse;font-size:14px;min-width:100%}
.hxa-canvas th,.hxa-canvas td{text-align:left;vertical-align:top;padding:6px 10px;border-bottom:1px solid var(--line)}
.hxa-canvas th{color:var(--text-2);font-weight:700}
@media (prefers-reduced-motion:reduce){.hxa-canvas *{transition:none!important;animation:none!important}}
`
    // 017g S3: cards look like pins, without the pins' own scroll box.
    const CARDS_CSS = PINS_CSS.replace(/\.hxa-pins/g, '.hxa-cards') + `
.hxa-cards{max-height:none;overflow:visible;padding:2px 0 6px;margin:6px 0 0;display:flex;flex-direction:column;gap:8px;max-width:44em}
`
    // 017h S1: the composer bar, ours. A quiet box in the panel colour, one accent Send.


    // Plan 029 Part D: the five themes, from the prototype's themes.css, as --hj-* tokens for both light and dark, and
    // the same values mapped onto DSH's --dsw-alias-* tokens so the chat, composer and menus follow the theme too.
    const THEME_CSS = `
:root{--hj-bg:#111111;--hj-paper:#1b1b1b;--hj-sunk:#161616;--hj-ink:#edebe5;--hj-ink2:#c4c1b9;--hj-ink3:#8a8780;--hj-line:#2c2c2c;--hj-line2:#3a3a3a;--hj-accent:#1c9ce5;--hj-accent-text:#6cc0f0;--hj-on-accent:#08131a;--hj-accent-soft:rgba(28,156,229,.14);--hj-focus:#6cc0f0;--hj-due:#e9a58c;--hj-ok:#9fcca9;--hj-err:#f28b82;--hj-paper-solid:#1b1b1b;--hj-mark:#1b1b1b;--hj-mark-edge:#000;--hj-mark-dots:#3a3a3a;--hj-shadow:0 1px 2px rgba(0,0,0,.4),0 8px 24px rgba(0,0,0,.35)}
:root[data-hx-theme='light']{--hj-bg:#f6f5f1;--hj-paper:#ffffff;--hj-sunk:#efede8;--hj-ink:#111111;--hj-ink2:#3a3a3a;--hj-ink3:#74726d;--hj-line:#e4e2dc;--hj-line2:#d2d0ca;--hj-accent:#1c9ce5;--hj-accent-text:#0b6ea8;--hj-on-accent:#0b0b0b;--hj-accent-soft:rgba(28,156,229,.12);--hj-focus:#0b6ea8;--hj-due:#9a3a22;--hj-ok:#1f6b3a;--hj-err:#b3261e;--hj-paper-solid:#ffffff;--hj-mark:#1b1b1b;--hj-mark-edge:#000;--hj-mark-dots:#3a3a3a;--hj-shadow:0 1px 2px rgba(17,17,17,.04),0 8px 24px rgba(17,17,17,.06)}
:root[data-hj-skin='paper']{--hj-bg:#1a1714;--hj-paper:#221e1a;--hj-sunk:#1d1a16;--hj-ink:#efe7da;--hj-ink2:#cbbfae;--hj-ink3:#8f8475;--hj-line:#332d27;--hj-line2:#443c34;--hj-accent:#e07a50;--hj-accent-text:#f0a07e;--hj-on-accent:#1a0e08;--hj-accent-soft:rgba(224,122,80,.14);--hj-focus:#f0a07e;--hj-mark:#2a241d;--hj-mark-dots:#6b6156}
:root[data-hj-skin='paper'][data-hx-theme='light']{--hj-bg:#f4efe6;--hj-paper:#fbf8f2;--hj-sunk:#ece5d8;--hj-ink:#1f1b16;--hj-ink2:#4a433a;--hj-ink3:#8a8073;--hj-line:#e4dccd;--hj-line2:#d6cbb8;--hj-accent:#c2603a;--hj-accent-text:#9c4524;--hj-on-accent:#fff8f2;--hj-accent-soft:rgba(194,96,58,.12);--hj-focus:#9c4524;--hj-mark:#2a241d;--hj-mark-dots:#6b6156}
:root[data-hj-skin='slate']{--hj-bg:#0f1115;--hj-paper:#161920;--hj-sunk:#12141a;--hj-ink:#e6e8ee;--hj-ink2:#b4b9c6;--hj-ink3:#7c8293;--hj-line:#242833;--hj-line2:#333949;--hj-accent:#7c7cf0;--hj-accent-text:#a5a5f7;--hj-on-accent:#0b0b16;--hj-accent-soft:rgba(124,124,240,.14);--hj-focus:#a5a5f7;--hj-mark:#1a1c24;--hj-mark-dots:#444a5c}
:root[data-hj-skin='slate'][data-hx-theme='light']{--hj-bg:#f3f4f7;--hj-paper:#ffffff;--hj-sunk:#eceef3;--hj-ink:#14161c;--hj-ink2:#3b4150;--hj-ink3:#737a8c;--hj-line:#e1e4ea;--hj-line2:#d2d7e0;--hj-accent:#5b5bd6;--hj-accent-text:#4343b8;--hj-on-accent:#ffffff;--hj-accent-soft:rgba(91,91,214,.12);--hj-focus:#4343b8;--hj-mark:#1a1c24;--hj-mark-dots:#444a5c}
:root[data-hj-skin='moss']{--hj-bg:#121411;--hj-paper:#191c18;--hj-sunk:#151714;--hj-ink:#e5e9e1;--hj-ink2:#b7beb0;--hj-ink3:#7f8878;--hj-line:#272b25;--hj-line2:#353b32;--hj-accent:#74b383;--hj-accent-text:#9ccfa8;--hj-on-accent:#0b120d;--hj-accent-soft:rgba(116,179,131,.14);--hj-focus:#9ccfa8;--hj-mark:#1c201b;--hj-mark-dots:#4a5346}
:root[data-hj-skin='moss'][data-hx-theme='light']{--hj-bg:#f2f3ef;--hj-paper:#fbfbf8;--hj-sunk:#e9ebe4;--hj-ink:#171a16;--hj-ink2:#3d4439;--hj-ink3:#7b8475;--hj-line:#e0e3da;--hj-line2:#d2d6ca;--hj-accent:#4f8a5b;--hj-accent-text:#376b42;--hj-on-accent:#ffffff;--hj-accent-soft:rgba(79,138,91,.12);--hj-focus:#376b42;--hj-mark:#1c201b;--hj-mark-dots:#4a5346}
:root[data-hj-skin='contrast']{--hj-bg:#000;--hj-paper:#0a0a0a;--hj-sunk:#000;--hj-ink:#fff;--hj-ink2:#ededed;--hj-ink3:#bdbdbd;--hj-line:#6b6b6b;--hj-line2:#8a8a8a;--hj-accent:#4da3ff;--hj-accent-text:#8cc4ff;--hj-on-accent:#00121f;--hj-accent-soft:rgba(77,163,255,.16);--hj-focus:#8cc4ff;--hj-mark:#000;--hj-mark-edge:#fff;--hj-mark-dots:#bdbdbd}
:root[data-hj-skin='contrast'][data-hx-theme='light']{--hj-bg:#fff;--hj-paper:#fff;--hj-sunk:#f0f0f0;--hj-ink:#000;--hj-ink2:#1a1a1a;--hj-ink3:#4a4a4a;--hj-line:#8a8a8a;--hj-line2:#6b6b6b;--hj-accent:#0057d9;--hj-accent-text:#0047b3;--hj-on-accent:#ffffff;--hj-accent-soft:rgba(0,87,217,.12);--hj-focus:#0047b3;--hj-mark:#000;--hj-mark-edge:#000;--hj-mark-dots:#4a4a4a}
/* DSH's own chrome follows the same theme (the chat, composer, menus and tool rows). */
html body{--dsw-alias-bg-base:var(--hj-bg)!important;--dsw-alias-bg-layer-1:var(--hj-paper)!important;--dsw-alias-bg-layer-2:var(--hj-paper)!important;--dsw-alias-bg-layer-3:var(--hj-paper)!important;--dsw-alias-bg-layer-4:var(--hj-paper)!important;--dsw-alias-bg-module-platform:var(--hj-sunk)!important;--dsw-alias-bg-overlay:var(--hj-paper)!important;--dsw-alias-card-fill:var(--hj-paper)!important;--dsw-alias-card-fill-hover:var(--hj-sunk)!important;--dsw-alias-label-primary:var(--hj-ink)!important;--dsw-alias-label-secondary:var(--hj-ink2)!important;--dsw-alias-label-tertiary:var(--hj-ink3)!important;--dsw-alias-label-caption:var(--hj-ink3)!important;--dsw-alias-label-dimmed:var(--hj-ink3)!important;--dsw-alias-label-on-color:var(--hj-on-accent)!important;--dsw-alias-border-l1:var(--hj-line)!important;--dsw-alias-border-l2:var(--hj-line)!important;--dsw-alias-border-l3:var(--hj-line2)!important;--dsw-alias-border-l4:var(--hj-line2)!important;--dsw-alias-border-selected:var(--hj-accent)!important;--dsw-alias-brand-primary:var(--hj-accent)!important;--dsw-alias-link:var(--hj-accent-text)!important;--dsw-alias-button-primary-fill:var(--hj-accent)!important;--dsw-alias-button-primary-hover:var(--hj-accent-text)!important;--dsw-alias-button-floating-fill:var(--hj-paper)!important;--dsw-alias-button-floating-hover:var(--hj-sunk)!important;--dsw-alias-interactive-bg-hover:var(--hj-accent-soft)!important;--dsw-alias-interactive-bg-active:var(--hj-accent-soft)!important;--dsw-alias-markdown-code-block:var(--hj-sunk)!important;--dsw-alias-markdown-code-block-banner:var(--hj-sunk)!important;--dsw-alias-markdown-inline-code:var(--hj-sunk)!important;--dsw-alias-state-business-primary:var(--hj-accent)!important;--dsw-alias-hovercard-bg:var(--hj-paper)!important}
`

    // 017i S1: the Register window, scoped to the rail and the page root. Dark first, light from the store.
    const HX_CSS = `
.hx-theme{--ground:var(--hj-bg);--raised:var(--hj-paper);--sunk:var(--hj-sunk);--ink:var(--hj-ink);--muted:var(--hj-ink2);--faint:var(--hj-ink3);--line:var(--hj-line);--line-2:var(--hj-line2);--brass:var(--hj-accent);--on-brass:var(--hj-on-accent);--brass-soft:var(--hj-accent-soft);--due:var(--hj-due);--ok:var(--hj-ok);--focus:var(--hj-focus);--paper:var(--hj-paper-solid);--paper-ink:var(--hj-ink);--paper-muted:var(--hj-ink2);--serif:"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif;--sans:"Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,"Helvetica Neue",sans-serif;--t-xs:13px;--t-s:14px;--t-b:16px;--t-m:18px;--t-l:22px;--t-xl:28px;--t-2xl:36px;--lh:1.55;--s1:4px;--s2:8px;--s3:12px;--s4:16px;--s5:24px;--s6:32px;--s7:48px;--s8:64px;--r1:4px;--r2:8px;--dur-s:160ms;--dur:220ms;--dur-l:320ms;--ease-out:cubic-bezier(.2,.7,.2,1);--rail-w:224px;background:var(--ground);color:var(--ink);font-family:var(--sans);font-size:var(--t-b);line-height:var(--lh);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
.hx-theme *{box-sizing:border-box}
.hx-theme button,.hx-theme input,.hx-theme textarea,.hx-theme select{font:inherit;color:inherit}
.hx-theme button{cursor:pointer}
.hx-theme h1,.hx-theme h2,.hx-theme h3,.hx-theme h4,.hx-theme p{margin:0}
.hx-theme ul,.hx-theme ol{margin:0;padding:0;list-style:none}
.hx-theme :focus-visible{outline:2px solid var(--focus);outline-offset:3px;border-radius:var(--r1)}
.hx-theme .sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.hx-theme .hx-label{font-size:var(--t-xs);letter-spacing:.06em;text-transform:uppercase;color:var(--faint);font-weight:600}
.hx-theme .hx-muted{color:var(--muted)}.hx-theme .hx-faint{color:var(--faint)}
.hx-theme .hx-btn{display:inline-flex;align-items:center;justify-content:center;gap:var(--s2);min-height:44px;padding:0 var(--s5);border-radius:var(--r1);border:1px solid var(--line-2);background:transparent;color:var(--ink);font-weight:600;font-size:var(--t-b);white-space:nowrap;transition:background var(--dur-s) var(--ease-out),border-color var(--dur-s) var(--ease-out)}
.hx-theme .hx-btn.hx-primary{background:var(--brass);border-color:var(--brass);color:var(--on-brass)}
.hx-theme .hx-btn.hx-quiet{border-color:transparent;color:var(--muted);padding:0 var(--s3)}
.hx-theme .hx-btn[disabled]{opacity:.45;cursor:not-allowed}
.hx-theme .hx-btn:not(.hx-primary):not([disabled]):hover{border-color:var(--ink);background:var(--brass-soft)}
.hx-theme .hx-btn.hx-primary:not([disabled]):hover{filter:brightness(1.08)}
.hx-theme .hx-link{background:none;border:0;padding:0;color:var(--ink);text-decoration:underline;text-decoration-color:var(--line-2);text-underline-offset:3px;font-weight:500;font-size:inherit}
.hx-theme .hx-link:hover{text-decoration-color:var(--brass)}
.hx-theme .hx-wrong{background:none;border:0;padding:var(--s1) 0;color:var(--faint);font-size:var(--t-s);text-decoration:underline;text-decoration-color:transparent;text-underline-offset:3px;min-height:32px}
.hx-theme .hx-wrong:hover{color:var(--ink);text-decoration-color:var(--line-2)}
/* C1: the sidebar of places and conversations */
.hx-side{box-sizing:border-box;display:flex;flex-direction:column;height:100%;min-height:0;background:var(--ground);border-right:1px solid var(--line);padding:12px 10px 18px;gap:2px;overflow:hidden;font-family:var(--sans);height:100vh;max-height:100vh}
.hx-side-brand{display:flex;align-items:center;gap:9px;padding:3px 8px 13px;flex:none}
.hx-side-word{font-weight:700;font-size:15.5px;letter-spacing:-.01em;color:var(--ink)}
.hx-side-word b{color:var(--brass);font-weight:700}
.hx-side-fold{margin-left:auto;border:0;background:none;color:var(--faint);width:26px;height:26px;border-radius:7px;font-size:17px;line-height:1;display:grid;place-items:center}
.hx-side-fold:hover{background:var(--raised);color:var(--ink)}
.hx-side-places{display:flex;flex-direction:column;gap:1px;padding-bottom:6px;flex:none}
.hx-side-item{display:flex;align-items:center;gap:10px;width:100%;min-height:34px;border:0;background:none;color:var(--muted);padding:0 10px;border-radius:8px;font-size:14px;text-align:left}
.hx-side-item svg{width:17px;height:17px;color:var(--faint);flex:none}
.hx-side-item:hover{background:var(--raised);color:var(--ink)}
.hx-side-item.is-on{background:var(--raised);color:var(--ink)}
.hx-side-ask{color:var(--ink);font-weight:500}
.hx-side-badge{margin-left:auto;background:var(--brass);color:var(--on-brass);font-size:11.5px;font-weight:600;min-width:20px;height:20px;border-radius:10px;display:grid;place-items:center;padding:0 6px;font-variant-numeric:tabular-nums}
.hx-side-scroll{flex:1;min-height:0;overflow-y:auto;margin:0 -4px;padding:0 4px;overscroll-behavior:contain}
.hx-side-label{font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:var(--faint);font-weight:600;padding:13px 8px 5px}
.hx-side-chat{display:flex;align-items:center;border-radius:8px;min-width:0}
.hx-side-chat:hover,.hx-side-chat.is-current{background:var(--raised)}
.hx-side-chat-main{flex:1;min-width:0;display:flex;align-items:center;gap:8px;border:0;background:none;padding:7px 8px;text-align:left;color:var(--muted);font-size:13.5px}
.hx-side-chat-main .ellipsis{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hx-side-chat.is-current .hx-side-chat-main{color:var(--ink)}
.hx-side-state{width:6px;height:6px;border-radius:50%;background:var(--brass);flex:none;animation:hx-breathe 1.6s ease-in-out infinite}
.hx-side-pin{width:34px;height:22px;flex:none;border:0;background:none;border-radius:6px;color:var(--faint);opacity:0;font-size:10.5px;line-height:1;display:grid;place-items:center}
.hx-side-chat:hover .hx-side-pin,.hx-side-pin:focus,.hx-side-pin[aria-pressed=true]{opacity:1}
.hx-side-pin[aria-pressed=true]{color:var(--brass)}
.hx-side-pin:hover{background:var(--line);color:var(--ink)}
.hx-side-empty{color:var(--faint);font-size:12.5px;padding:4px 8px}
.hx-side-foot{margin-top:6px;padding-top:6px;position:relative;flex:none}
.hx-side-me{display:flex;align-items:center;gap:9px;width:100%;border:0;background:none;padding:6px 8px;border-radius:8px;color:var(--ink);text-align:left;font-size:13.5px;min-width:0}
.hx-side-me:hover{background:var(--raised)}
.hx-side-avatar{width:24px;height:24px;border-radius:50%;background:var(--brass);color:var(--on-brass);display:grid;place-items:center;font-size:12px;font-weight:600;flex:none}
.hx-side-me-more{margin-left:auto;color:var(--faint);font-size:15px;line-height:1}
.hx-side-menu{position:absolute;bottom:calc(100% + 6px);left:0;right:0;background:var(--raised);border:1px solid var(--line);border-radius:10px;padding:5px;display:flex;flex-direction:column;gap:1px;box-shadow:var(--shadow);z-index:20}
.hx-side-menu>button{border:0;background:none;text-align:left;padding:7px 9px;border-radius:6px;color:var(--ink);font-size:13px}
.hx-side-menu>button:hover{background:var(--line)}
.hx-side-menu-settings{border-top:1px solid var(--line);margin-top:4px;padding-top:4px}
.hx-side.is-rail{align-items:center;padding:12px 6px;gap:5px}
.hx-side-rail-brand{border:0;background:none;padding:2px 0 12px;display:grid;place-items:center}
.hx-side-rail-btn{width:40px;height:36px;border:0;background:none;border-radius:8px;display:grid;place-items:center;color:var(--muted);position:relative}
.hx-side-rail-btn svg{width:18px;height:18px}
.hx-side-rail-btn:hover{background:var(--raised);color:var(--ink)}
.hx-side-rail-me{margin-top:auto}
.hx-side.is-rail .hx-side-badge{position:absolute;top:2px;right:1px;min-width:15px;height:15px;font-size:9.5px;padding:0 4px;margin:0}
.hx-side.is-rail .hx-side-avatar{width:24px;height:24px}
.st-seg{display:inline-flex;gap:2px;background:var(--sunk);border:1px solid var(--line);padding:3px;border-radius:9px}
.st-seg button{border:0;background:none;padding:5px 11px;border-radius:6px;font-size:12.5px;color:var(--faint);white-space:nowrap}
.st-seg button.on{color:var(--ink);background:var(--raised);box-shadow:inset 0 0 0 1px var(--line)}
/* C3: You, shaped like a settings window */
.hx-theme.st-frame{display:grid;grid-template-columns:250px minmax(0,1fr);height:calc(100% - 32px);width:calc(100% - 32px);max-width:1040px;margin:16px auto;border:1px solid var(--line);border-radius:14px;background:var(--raised);overflow:hidden;color:var(--ink)}
.st-nav{display:flex;flex-direction:column;padding:12px;border-right:1px solid var(--line);overflow-y:auto;background:var(--sunk);min-height:0}
.st-search{display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:9px;background:var(--raised);border:1px solid var(--line);color:var(--faint);margin-bottom:8px}
.st-search input{flex:1;border:0;background:none;outline:none;color:var(--ink);font:inherit;font-size:13px;min-width:0}
.st-search:focus-within{border-color:var(--brass)}
.st-group{display:flex;flex-direction:column;gap:1px;padding:7px 0;border-bottom:1px solid var(--line)}
.st-group:last-of-type{border-bottom:0}
.st-item{display:block;width:100%;padding:7px 9px;border:0;border-radius:8px;background:none;color:var(--muted);text-align:left;font-size:13.5px}
.st-item:hover{color:var(--ink)}
.st-item.on{color:var(--ink);background:var(--raised);box-shadow:inset 0 0 0 1px var(--line)}
.st-item-in{display:flex;align-items:center;gap:10px}
.st-body{display:flex;flex-direction:column;min-height:0;min-width:0}
.st-head{display:flex;align-items:center;justify-content:space-between;padding:12px 20px 0 28px;font-size:12px;color:var(--faint);text-transform:uppercase;letter-spacing:.06em}
.st-content{flex:1;overflow-y:auto;padding:4px 28px 40px;min-height:0}
.st-head-who{display:inline-flex;align-items:center;gap:7px}
.st-h{font-size:15.5px;font-weight:600;margin:24px 0 6px}
.st-content > .st-h:first-child,.st-content > div:first-child > .st-h{margin-top:8px}
.st-intro{color:var(--faint);font-size:13.5px;margin:8px 0}
.st-read{font-family:var(--serif);font-size:20px;line-height:1.45;margin:10px 0 6px;color:var(--ink)}
.st-row{display:flex;align-items:center;gap:20px;padding:14px 0;border-bottom:1px solid var(--line);flex-wrap:wrap;row-gap:8px}
.st-row-text{flex:1;min-width:220px;text-align:left}
.st-row-title{font-size:14.5px;color:var(--ink)}
.st-row-note{font-size:13px;color:var(--faint);margin-top:2px}
.st-row-ctl{display:flex;align-items:center;gap:8px;flex:none;margin-left:auto;flex-wrap:wrap;justify-content:flex-end}
.st-value{font-size:13.5px;color:var(--muted);max-width:320px;text-align:right}
.st-ask{border:0;background:none;font-size:12.5px;color:var(--brass);opacity:0;transition:opacity .15s}
.st-row:hover .st-ask,.st-ask:focus{opacity:1}
.st-note{flex-basis:100%;font-size:12.5px;color:var(--err);margin:2px 0 0}
.st-btn{border:1px solid var(--line);background:var(--sunk);color:var(--ink);border-radius:8px;padding:5px 12px;font-size:13px;text-decoration:none}
.st-btn:hover{border-color:var(--muted)}
.st-btn.primary{background:var(--brass);border-color:var(--brass);color:var(--on-brass);font-weight:600}
.st-btn.quiet{background:none;border-color:transparent;color:var(--faint)}
.st-tick{color:var(--brass);display:inline-flex;align-items:center;font-size:13px}
.st-edit{display:flex;gap:6px;align-items:flex-start;flex-wrap:wrap;flex-basis:100%;justify-content:flex-end}
.st-edit textarea{width:min(420px,100%);min-height:32px;border:1px solid var(--brass);background:var(--ground);color:var(--ink);border-radius:8px;padding:6px 9px;font:inherit;font-size:13.5px;outline:none;resize:vertical}
.st-open{border-bottom:1px solid var(--line)}
.st-open-head{width:100%;display:flex;align-items:center;gap:14px;border:0;background:none;padding:14px 0;color:inherit;text-align:left}
.st-open-head:hover .st-row-title{color:var(--brass)}
.st-open-body{padding:0 0 16px}
.st-para{margin:0 0 10px;font-size:13.5px;color:var(--muted);line-height:1.55;max-width:620px}
.st-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;margin:6px 0 4px}
.st-card{border:1px solid var(--line);border-radius:10px;padding:12px;background:var(--sunk)}
.st-q-answer{display:flex;flex-direction:column;align-items:stretch;gap:6px;margin-top:8px;flex-basis:auto;margin-left:0}
.st-q-answer textarea{width:100%;min-height:42px;border:1px solid var(--line);background:var(--ground);color:var(--ink);border-radius:8px;padding:6px 8px;font:inherit;font-size:13px;outline:none;resize:vertical}
.st-q-answer textarea:focus{border-color:var(--brass)}
.st-q-answer .st-btn{align-self:flex-end}
.st-proposal-actions{display:flex;gap:6px;justify-content:flex-end}
.st-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 4px}
.st-chip{border:1px solid var(--line);background:var(--sunk);border-radius:999px;padding:4px 11px;font-size:13px;color:var(--muted)}
.st-chip.add{background:none;border-style:dashed;color:var(--faint)}
/* C4: Appearance */
.sk-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;margin:10px 0 4px}
.sk-card{position:relative;border:1px solid var(--line);border-radius:12px;padding:0;background:none;text-align:left;overflow:hidden;color:inherit}
.sk-card.on{border-color:var(--brass);box-shadow:0 0 0 1px var(--brass)}
.sk-prev{height:76px;display:flex;gap:8px;padding:10px;align-items:flex-start}
.sk-prev .lines{flex:1;display:flex;flex-direction:column;gap:5px;padding-top:3px}
.sk-prev .lines i{display:block;height:6px;border-radius:3px}
.sk-name{padding:8px 10px;font-size:13px;border-top:1px solid var(--line);display:flex;justify-content:space-between;gap:6px}
.sk-name small{color:var(--faint);font-size:11.5px;text-align:right}
.sig-row{display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin:12px 0}
.sig-row figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:6px;font-size:12px;color:var(--faint);padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--ground)}
/* C2: Roles and People */
.hx-tabs{display:flex;flex-wrap:wrap;gap:4px;margin:14px 0 10px}
.hx-tab{display:inline-flex;align-items:center;gap:6px;border:0;background:none;padding:6px 12px;border-radius:999px;color:var(--muted);font-size:13px}
.hx-tab:hover{color:var(--ink)}
.hx-tab.on{color:var(--ink);background:var(--raised);box-shadow:inset 0 0 0 1px var(--line)}
.hx-tab-n{font-size:11.5px;color:var(--faint);font-variant-numeric:tabular-nums}
.hx-roles,.hx-people{display:flex;flex-direction:column;gap:1px;margin-top:4px}
.hx-role-row{display:flex;align-items:center;gap:6px;border-radius:10px;min-width:0}
.hx-role-row:hover{background:var(--raised)}
.hx-role-main{flex:1;min-width:0;display:flex;align-items:center;gap:12px;border:0;background:none;padding:9px 8px;text-align:left;color:var(--ink)}
.hx-role-tile{width:28px;height:28px;flex:none;border-radius:7px;border:1px solid var(--line-2);background:var(--raised);display:grid;place-items:center;font-size:12.5px;font-weight:600;color:var(--muted)}
.hx-role-text{display:flex;flex-direction:column;gap:1px;min-width:0}
.hx-role-text b{font-weight:500;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hx-role-text span{font-size:12.5px;color:var(--faint);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hx-role-date{flex:none;font-size:12px;color:var(--faint);font-variant-numeric:tabular-nums;padding:0 4px}
.hx-role-act{flex:none;min-height:28px;padding:0 10px;font-size:12.5px;margin-right:8px;opacity:0}
.hx-role-row:hover .hx-role-act,.hx-role-act:focus{opacity:1}
.hx-role-receipt{display:flex;align-items:center;gap:10px;padding:8px 12px;margin:8px 0;border:1px solid var(--line);border-radius:9px;background:var(--raised);font-size:13px;color:var(--muted)}
.hx-role-receipt .hx-link{margin-left:auto}
.hx-empty{color:var(--faint);font-size:13.5px;padding:16px 4px}
.hx-person-group{display:flex;align-items:center;gap:12px;width:100%;border:0;background:none;padding:9px 8px;border-radius:10px;text-align:left;color:var(--ink)}
.hx-person-group:hover{background:var(--raised)}
.hx-person-group .hx-role-date{margin-left:auto;color:var(--faint)}
/* rail */
.hx-rail{display:flex;flex-direction:column;height:100%;overflow:hidden;border-right:1px solid var(--line);padding:var(--s5) var(--s3);gap:var(--s1)}
.hx-rail .hx-mark{display:flex;align-items:baseline;gap:var(--s2);padding:0 var(--s3) var(--s6)}
.hx-rail .hx-mark b{font-family:var(--serif);font-size:var(--t-l);font-weight:600;letter-spacing:.01em}
.hx-rail .hx-mark span{font-size:var(--t-xs);color:var(--faint)}
.hx-nav{display:flex;align-items:center;gap:var(--s3);width:100%;min-height:44px;padding:0 var(--s3);border:0;border-radius:var(--r1);background:transparent;color:var(--muted);text-align:left;font-weight:500;position:relative;font-size:var(--t-b)}
.hx-nav svg{width:20px;height:20px;flex:none}
.hx-nav[aria-current="page"]{color:var(--ink);background:var(--raised)}
.hx-nav[aria-current="page"]::before{content:"";position:absolute;left:0;top:12px;bottom:12px;width:2px;background:var(--brass);border-radius:2px}
.hx-nav:hover{color:var(--ink)}
.hx-nav-sub{min-height:36px;padding-left:calc(var(--s3) + 28px);font-size:var(--t-s, 13px);font-weight:400}
.hx-nav-sub svg{width:16px;height:16px}
.hx-count{margin-left:auto;font-size:var(--t-xs);color:var(--faint);font-variant-numeric:tabular-nums}
.hx-foot{margin-top:auto;padding:var(--s3);font-size:var(--t-xs);color:var(--faint);line-height:1.5}
.hx-account{margin:0 0 var(--s3) -4px}
.hx-foot b{display:block;color:var(--muted);font-weight:600}
/* page frame */
.hx-root{display:grid;grid-template-rows:auto minmax(0,1fr);height:100%;min-width:0}
.hx-line{display:flex;align-items:center;gap:var(--s3);min-height:56px;padding:0 var(--s6);border-bottom:1px solid var(--line)}
.hx-line-btn{display:flex;align-items:center;gap:var(--s3);min-height:44px;flex:1 1 auto;min-width:0;background:none;border:0;padding:0;text-align:left}
.hx-pulse{width:8px;height:8px;border-radius:50%;background:var(--brass);flex:none;animation:hx-breathe 2.4s ease-in-out infinite}
.hx-who{font-family:var(--serif);font-weight:600;flex:none}
.hx-what{color:var(--ink);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hx-step{color:var(--faint);font-size:var(--t-s);flex:none}
.hx-watch{flex:none;font-size:var(--t-s);color:var(--muted);display:flex;align-items:center;gap:var(--s1)}
.hx-line-btn:hover .hx-watch{color:var(--ink)}
.hx-watch svg{width:18px;height:18px}
@keyframes hx-breathe{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes hx-settle{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
.hx-scroll{overflow-y:auto;overscroll-behavior:contain;min-height:0}
.hx-page{max-width:1180px;padding:var(--s7) var(--s6) var(--s8);margin:0 auto}
.hx-head{display:grid;gap:var(--s2);margin-bottom:var(--s6)}
.hx-date{font-size:var(--t-s);color:var(--faint)}
.hx-title{font-family:var(--serif);font-size:var(--t-2xl);line-height:1.15;font-weight:500;letter-spacing:-.005em}
.hx-sub{color:var(--muted);font-size:var(--t-m);max-width:60ch}
/* today */
.hx-today{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:var(--s7);align-items:start}
.hx-today-main{display:grid;gap:var(--s6);min-width:0}
.hx-consult{display:grid;gap:var(--s5);padding:var(--s6);background:var(--raised);border-radius:var(--r2);border:1px solid var(--line);animation:hx-settle var(--dur) var(--ease-out)}
.hx-c-top{display:flex;align-items:baseline;gap:var(--s4);flex-wrap:wrap}
.hx-kind{font-size:var(--t-s);font-weight:700;letter-spacing:.04em;color:var(--brass)}
.hx-c-due{margin-left:auto;font-size:var(--t-s);color:var(--due);font-weight:600;white-space:nowrap;display:inline-flex;align-items:center;gap:var(--s2)}
.hx-c-due svg{width:16px;height:16px}
.hx-c-head{display:grid;gap:var(--s2)}
.hx-c-title{font-family:var(--serif);font-size:var(--t-xl);line-height:1.2;font-weight:500}
.hx-c-line{font-size:var(--t-m);color:var(--ink)}
.hx-why{display:grid;gap:2px;padding-left:var(--s4);border-left:1px solid var(--line-2)}
.hx-why p:first-child{color:var(--ink)}
.hx-src{font-size:var(--t-s);color:var(--faint)}
.hx-actions{display:flex;flex-wrap:wrap;gap:var(--s3);align-items:center}
.hx-actions .hx-wrong{margin-left:auto}
.hx-foot-row{display:flex;gap:var(--s4);align-items:center;flex-wrap:wrap;border-top:1px solid var(--line);padding-top:var(--s3);font-size:var(--t-s);color:var(--faint)}
.hx-answered{display:grid;gap:var(--s4);animation:hx-settle var(--dur) var(--ease-out)}
.hx-answered-you{display:flex;gap:var(--s3);align-items:baseline;flex-wrap:wrap}
.hx-answered-you .hx-label{color:var(--ok)}
.hx-answered-hax{font-family:var(--serif);font-size:var(--t-m);line-height:1.5}
.hx-filed{display:flex;align-items:center;gap:var(--s3);flex-wrap:wrap;font-size:var(--t-s);color:var(--muted)}
.hx-queue-head{display:flex;align-items:baseline;justify-content:space-between;gap:var(--s4);margin-bottom:var(--s2)}
.hx-queue{border-top:1px solid var(--line)}
.hx-q-item{display:grid;grid-template-columns:120px minmax(0,1fr) auto;gap:var(--s4);align-items:center;width:100%;min-height:56px;padding:var(--s2);border:0;border-bottom:1px solid var(--line);background:none;text-align:left;border-radius:0}
.hx-q-item[aria-current="true"]{background:var(--brass-soft)}
.hx-q-kind{font-size:var(--t-s);color:var(--muted);font-weight:600}
.hx-q-title{min-width:0}
.hx-q-title b{display:block;font-family:var(--serif);font-weight:500;font-size:var(--t-b);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hx-q-title span{display:block;font-size:var(--t-s);color:var(--faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hx-q-when{font-size:var(--t-s);color:var(--faint);white-space:nowrap}
.hx-aside{display:grid;gap:var(--s6);position:sticky;top:var(--s5)}
.hx-report{display:grid;gap:var(--s2)}
.hx-report-text{font-size:var(--t-m);color:var(--ink)}
.hx-since{font-size:var(--t-s);color:var(--faint)}
.hx-next-list{display:grid;gap:var(--s3);border-top:1px solid var(--line);padding-top:var(--s3)}
.hx-next-list li{display:grid;grid-template-columns:96px minmax(0,1fr);gap:var(--s3);font-size:var(--t-s);color:var(--muted)}
.hx-next-when{color:var(--faint)}
.hx-next-when.now{color:var(--brass);font-weight:600}
/* search */
.hx-tabs{display:flex;gap:var(--s5);border-bottom:1px solid var(--line);margin-bottom:var(--s5)}
.hx-tab{background:none;border:0;border-bottom:2px solid transparent;padding:var(--s3) 0;color:var(--muted);font-weight:600;font-size:var(--t-b)}
.hx-tab[aria-selected="true"]{color:var(--ink);border-bottom-color:var(--brass)}
.hx-stage{margin-bottom:var(--s5)}
.hx-stage-head{display:flex;align-items:baseline;justify-content:space-between;border-bottom:1px solid var(--line);padding-bottom:var(--s2);margin-bottom:var(--s1)}
.hx-stage-head h2{font-size:var(--t-xs);letter-spacing:.06em;text-transform:uppercase;color:var(--faint);font-weight:600}
.hx-stage-head span{font-size:var(--t-s);color:var(--faint)}
.hx-role{display:grid;grid-template-columns:minmax(0,1fr) 220px 120px;gap:var(--s4);align-items:center;width:100%;min-height:64px;padding:var(--s3) var(--s2);border:0;border-bottom:1px solid var(--line);background:none;text-align:left;border-radius:0}
.hx-role:hover{background:var(--brass-soft)}
.hx-role-name b{display:block;font-family:var(--serif);font-weight:500;font-size:var(--t-m)}
.hx-role-name span{display:block;font-size:var(--t-s);color:var(--faint)}
.hx-role-stands{font-size:var(--t-s);color:var(--muted);min-width:0}
.hx-role-when{font-size:var(--t-s);color:var(--faint);text-align:right;white-space:nowrap}
.hx-book-row{display:grid;grid-template-columns:220px 120px minmax(0,1fr);gap:var(--s4);align-items:baseline;padding:var(--s3) var(--s2);border-bottom:1px solid var(--line);font-size:var(--t-s)}
.hx-book-row b{font-family:var(--serif);font-weight:500;font-size:var(--t-b)}
.hx-book-row .k{color:var(--faint)}
.hx-book-row .n{color:var(--muted)}
/* you */
.hx-you{display:grid;grid-template-columns:200px minmax(0,1fr);gap:var(--s6);align-items:start}
.hx-toc{display:grid;gap:var(--s1);position:sticky;top:var(--s5)}
.hx-toc button{text-align:left;background:none;border:0;padding:var(--s2);color:var(--muted);border-radius:var(--r1);font-size:var(--t-s)}
.hx-toc button[aria-current="true"]{color:var(--ink);background:var(--raised)}
.hx-sect{padding:var(--s5) 0;border-top:1px solid var(--line)}
.hx-sect:first-child{border-top:0;padding-top:0}
.hx-sect-head h2{font-family:var(--serif);font-size:var(--t-l);font-weight:500}
.hx-sect-head p{color:var(--muted);font-size:var(--t-s);margin-top:var(--s1)}
.hx-facts{display:grid;margin-top:var(--s3)}
.hx-fact{display:grid;grid-template-columns:200px minmax(0,1fr) 220px;gap:var(--s4);align-items:baseline;padding:var(--s3) 0;border-bottom:1px solid var(--line)}
.hx-fact .k{color:var(--muted);font-size:var(--t-s)}
.hx-fact .v{font-size:var(--t-b)}
.hx-fact .s{color:var(--faint);font-size:var(--t-s)}
.hx-guess{display:flex;align-items:flex-start;justify-content:space-between;gap:var(--s4);padding:var(--s4) 0;border-bottom:1px solid var(--line)}
.hx-guess .s{color:var(--faint);font-size:var(--t-s);margin-top:2px}
.hx-guess-acts{display:flex;gap:var(--s2);flex:none}
.hx-rule{padding:var(--s3) 0;border-bottom:1px solid var(--line)}
.hx-rule .s{color:var(--faint);font-size:var(--t-s)}
.hx-doc{display:flex;align-items:center;justify-content:space-between;gap:var(--s4);padding:var(--s4) 0;border-bottom:1px solid var(--line)}
.hx-doc b{display:block;font-size:var(--t-b)}
.hx-doc span{color:var(--faint);font-size:var(--t-s)}
.hx-seg{display:inline-flex;border:1px solid var(--line-2);border-radius:var(--r1);padding:2px;gap:2px}
.hx-seg label{display:inline-flex;align-items:center;gap:var(--s2);padding:var(--s2) var(--s3);border-radius:2px;cursor:pointer;font-size:var(--t-s)}
.hx-seg label:has(input:checked){background:var(--brass);color:var(--on-brass)}
.hx-seg input{position:absolute;opacity:0;pointer-events:none}
/* plan */
.hx-goal{font-family:var(--serif);font-size:var(--t-xl);line-height:1.35;max-width:48ch;margin-bottom:var(--s2)}
.hx-tracks{display:grid;grid-template-columns:1fr 1fr;gap:var(--s4);margin:var(--s5) 0}
.hx-track{padding:var(--s5);border:1px solid var(--line);border-radius:var(--r2);background:var(--raised)}
.hx-track h3{font-family:var(--serif);font-size:var(--t-l);font-weight:500;margin:var(--s1) 0}
.hx-track p{color:var(--muted);font-size:var(--t-s)}
.hx-week{display:grid;grid-template-columns:160px 1fr 1fr;gap:var(--s4);padding:var(--s4) 0;border-bottom:1px solid var(--line)}
.hx-week.now{background:var(--brass-soft)}
.hx-week .wk{font-family:var(--serif);font-size:var(--t-b)}
.hx-week .tr{font-size:var(--t-xs);letter-spacing:.06em;text-transform:uppercase;color:var(--faint);font-weight:600;margin-bottom:var(--s1)}
.hx-week ul{display:grid;gap:var(--s1);font-size:var(--t-s);color:var(--muted)}
.hx-gaps{display:grid;grid-template-columns:1fr 1fr;gap:var(--s4)}
.hx-gap{padding:var(--s4);border:1px solid var(--line);border-radius:var(--r2)}
.hx-gap b{font-size:var(--t-b)}
.hx-gap p{color:var(--muted);font-size:var(--t-s);margin-top:var(--s1)}
.hx-bar{height:4px;background:var(--line);border-radius:2px;margin-top:var(--s3);overflow:hidden}
.hx-bar i{display:block;height:100%;background:var(--brass);transform-origin:left}
/* sheet */
.hx-sheet{width:min(760px,92vw);max-height:88vh;padding:0;border:1px solid var(--line-2);border-radius:var(--r2);background:var(--raised);color:var(--ink);box-shadow:0 24px 80px rgba(0,0,0,.55);margin:auto}
.hx-sheet.hx-wide{width:min(1080px,96vw)}
.hx-sheet::backdrop{background:rgba(0,0,0,.58)}
.hx-sheet-bar{display:flex;align-items:center;justify-content:space-between;padding:var(--s4) var(--s5);border-bottom:1px solid var(--line)}
.hx-sheet-body{padding:var(--s5) var(--s6) var(--s7);overflow-y:auto;max-height:calc(88vh - 64px)}
.hx-sheet-close{background:none;border:0;padding:var(--s2);color:var(--muted);min-width:44px;min-height:44px}
.hx-dos-title{font-family:var(--serif);font-size:var(--t-xl);font-weight:500;line-height:1.2}
.hx-dos-stands{font-size:var(--t-m);margin:var(--s2) 0 var(--s5)}
.hx-dos-sect{margin-top:var(--s5);padding-top:var(--s4);border-top:1px solid var(--line)}
.hx-dos-sect h3{font-size:var(--t-xs);letter-spacing:.06em;text-transform:uppercase;color:var(--faint);font-weight:600;margin-bottom:var(--s2)}
.hx-fits{display:grid}
.hx-fits li{display:grid;grid-template-columns:minmax(0,1fr) 220px;gap:var(--s4);padding:var(--s2) 0;border-bottom:1px solid var(--line);font-size:var(--t-s)}
.hx-fits .s{color:var(--faint)}
.hx-story{display:grid}
.hx-story li{display:grid;grid-template-columns:110px minmax(0,1fr);gap:var(--s4);padding:var(--s2) 0;border-bottom:1px solid var(--line);font-size:var(--t-s)}
.hx-story .d{color:var(--faint);white-space:nowrap}
.hx-story .s{display:block;color:var(--faint);font-size:var(--t-xs)}
.hx-story li.you .t>span:first-child{color:var(--ink);font-weight:600}
.hx-dos-paper{font-size:var(--t-s);color:var(--ink);line-height:1.6;max-width:44em}
.hx-dos-paper h3,.hx-dos-paper h4,.hx-dos-paper h5,.hx-dos-paper h6{text-transform:none;letter-spacing:0;color:var(--ink);font-weight:600}
.hx-dos-paper h3{font-size:var(--t-b);font-family:var(--serif);margin:var(--s4) 0 var(--s1)}.hx-dos-paper h4,.hx-dos-paper h5,.hx-dos-paper h6{font-size:var(--t-s);margin:var(--s3) 0 var(--s1)}
.hx-dos-paper p{margin:0 0 var(--s2)}.hx-dos-paper ul{margin:0 0 var(--s2);padding-left:20px;list-style:disc}.hx-dos-paper li{margin:2px 0}
.hx-dos-paper table{border-collapse:collapse;font-size:var(--t-xs)}.hx-dos-paper td,.hx-dos-paper th{border:1px solid var(--line);padding:4px 6px;text-align:left;vertical-align:top}
.hx-advert{background:var(--paper);color:var(--paper-ink);padding:var(--s5);border-radius:var(--r1);font-family:var(--serif);font-size:var(--t-b);line-height:1.6;white-space:pre-line}
.hx-paper-block{background:var(--paper);color:var(--paper-ink);padding:var(--s5);border-radius:var(--r1);font-family:var(--serif);font-size:var(--t-b);line-height:1.6;max-height:420px;overflow:auto;white-space:pre-wrap}
.hx-paper-block h4,.hx-paper-block h5{color:var(--paper-ink)}
.hx-paper-block .who{color:var(--paper-muted)}
.hx-cv{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--s4);margin-top:var(--s4)}
.hx-cv .hx-cv-paper{max-height:64vh;overflow:auto;margin:0}
.hx-cv-text{background:var(--paper);color:var(--paper-ink);padding:var(--s6);border-radius:var(--r1);font-family:var(--serif);font-size:15px;line-height:1.55}
.hx-cv-text h3{font-size:22px;margin:0 0 4px}
.hx-cv-text h4{font-size:16px;margin:16px 0 4px;letter-spacing:.02em}
.hx-cv-text h5{font-size:14px;margin:12px 0 2px;color:var(--paper-muted)}
.hx-cv-text p{margin:0 0 7px}
.hx-cv-text p.li{padding-left:10px}
.hx-cv iframe{width:100%;height:64vh;border:1px solid var(--line);border-radius:var(--r1);background:var(--paper)}
.hx-cv-none{padding:var(--s5);border:1px dashed var(--line-2);border-radius:var(--r1);color:var(--muted);font-size:var(--t-s)}
@media (max-width:900px){.hx-cv{grid-template-columns:1fr}}
/* watch */
.hx-tasks{display:grid;gap:var(--s3)}
.hx-task{border:1px solid var(--line);border-radius:var(--r2);background:var(--raised);overflow:hidden}
.hx-task summary{display:flex;align-items:center;gap:var(--s3);padding:var(--s4);cursor:pointer;list-style:none}
.hx-task summary::-webkit-details-marker{display:none}
.hx-task summary b{font-family:var(--serif);font-weight:500;font-size:var(--t-b);flex:1;min-width:0}
.hx-task summary .w{font-size:var(--t-s);color:var(--faint)}
.hx-task summary .w.now{color:var(--brass)}
.hx-task summary svg{width:18px;height:18px;transition:transform var(--dur-s) var(--ease-out)}
.hx-task[open] summary svg{transform:rotate(90deg)}
.hx-steps{padding:0 var(--s4) var(--s4);display:grid}
.hx-step{display:grid;grid-template-columns:20px minmax(0,1fr);gap:var(--s3);padding:var(--s2) 0;border-top:1px solid var(--line);font-size:var(--t-s)}
.hx-step .dot{width:8px;height:8px;border-radius:50%;border:1px solid var(--line-2);margin-top:7px}
.hx-step.done .dot{background:var(--ok);border-color:var(--ok)}
.hx-step.live .dot{background:var(--brass);border-color:var(--brass);animation:hx-breathe 2s ease-in-out infinite}
.hx-step .did{display:block;color:var(--faint);font-size:var(--t-xs)}
.hx-step .hx-step-w{color:var(--faint);font-size:var(--t-xs);display:block;margin-top:2px}
.hx-op{display:grid;gap:var(--s3);animation:hx-settle var(--dur) var(--ease-out)}
.hx-op-head{display:flex;gap:var(--s3);align-items:center;flex-wrap:wrap}
.hx-op-head svg{width:16px;height:16px;flex:none;color:var(--ok)}
.hx-op-head .hx-label{color:var(--ok)}
.hx-op-head.live .hx-label{color:var(--brass)}
.hx-op-head.failed .hx-label{color:var(--bad,#c0392b)}
.hx-op .hx-steps{padding:0;border:1px solid var(--line);border-radius:var(--r,8px);padding:0 var(--s3)}
.hx-op .hx-steps .hx-step:first-child{border-top:0}
.hx-talk-head{display:grid;grid-template-rows:auto auto;background:var(--ground);color:var(--ink)}
.hx-talk-headbar{display:flex;align-items:center;gap:var(--s3);min-height:48px;padding:0 var(--s6);border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.hx-talk-headbar > *{min-width:0}
.hx-system{margin-top:var(--s5);padding-top:var(--s3);border-top:1px solid var(--line);display:grid;gap:var(--s1)}
.hx-system .hx-label{padding:0 var(--s3)}
@media (max-width:1100px){.hx-today{grid-template-columns:1fr}.hx-aside{position:static;grid-template-columns:1fr 1fr}.hx-you{grid-template-columns:1fr}.hx-toc{position:static;display:flex;flex-wrap:wrap}.hx-tracks,.hx-gaps{grid-template-columns:1fr}.hx-role{grid-template-columns:minmax(0,1fr) 140px}.hx-role-stands{display:none}.hx-fact{grid-template-columns:150px minmax(0,1fr)}.hx-fact .s{grid-column:2}}
@media (prefers-reduced-motion:reduce){.hx-theme *{animation:none!important;transition:none!important}}
`

    function Style() { return h('style', null, CSS + LANE_CSS + TODAY_CSS + PINS_CSS + CANVAS_CSS + CARDS_CSS + ONBOARD_CSS) }
    function HxStyle() { return h('style', null, HX_CSS) }

    // ---- the column (the frame's `sidebar` seat) ----

    function ago(ms) {
      if (!ms) return ''
      const m = Math.round((Date.now() - ms) / 60000)
      if (m < 1) return 'now'
      if (m < 60) return `${m}m`
      const h = Math.round(m / 60)
      return h < 24 ? `${h}h` : `${Math.round(h / 24)}d`
    }

    function Chats({ rows, rail, openChat, active }) {
      const [all, setAll] = React.useState(false)
      if (!rows.length) return rail ? null : h('div', { className: 'row sub', style: { cursor: 'default' } }, h('span', { className: 'lbl' }, 'No other chats yet'))
      const shown = all ? rows : rows.slice(0, 10)
      return [
        ...shown.map((r) => h('button', { key: r.id, type: 'button', className: r.current && active === null ? 'row chat sub on' : 'row chat sub', 'aria-current': r.current && active === null ? 'page' : undefined, title: rail ? r.title : undefined, onClick: () => openChat(r.id) },
          h('span', { className: `st ${r.state}`, title: r.state === 'waiting' ? 'waiting for you' : r.state === 'unread' ? 'finished, not read' : r.state }),
          rail ? null : h('span', { className: 'lbl' }, r.title),
          rail ? null : h('span', { className: 'ago' }, ago(r.updatedAt)))),
        !rail && rows.length > 10 ? h('button', { key: 'more', type: 'button', className: 'more', onClick: () => setAll(!all) }, all ? 'Show fewer' : `Show all ${rows.length}`) : null,
      ]
    }

    function Column({ collapsed, drawer, usePanelInfo, useCampaign, useSystem, useSessions, useSessionStatus, useWorkspaces, renderSlot, select, toggle, newTask, openChat, openHome }) {
      const data = useCampaign((s) => s)
      const list = useSessions ? useSessions((s) => s) : null
      const statuses = useSessionStatus ? useSessionStatus((s) => s) : null
      const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null
      const system = useSystem((s) => s)
      const active = usePanelInfo ? usePanelInfo((info) => info.activePanelId) : null
      const [systemOpen, setSystemOpen] = React.useState(false)
      const [open, setOpen] = React.useState({ search: false, you: false, chats: false })
      const cfg = config()
      const go = (key) => select(key, { drawer: Boolean(drawer) })
      const rail = Boolean(collapsed) && !drawer
      const chats = chatRows({ list, workspaces, statuses, workspace: cfg.workspace })
      const ready = Boolean(appWorkspace(workspaces?.items, cfg.workspace))
      const home = homeId()
      // A blank home chat is not in the chat list, so the main view's session is asked too.
      const atHome = active === null && Boolean(home) && (chats.some((r) => r.id === home && r.current) || navigation?.mainReference?.sessionId === home)
      const needsNow = data.today ? pinsView(data.today).pins.some((p) => p.urgency === 'now') : false
      const strip = liveStrip(chats)
      const flip = (k) => setOpen({ ...open, [k]: !open[k] })

      const row = (key, label, icon, onClick, { on = false, extra = null } = {}) => h('button', {
        key, type: 'button', className: on ? 'row on' : 'row', title: rail ? label : undefined, 'aria-current': on ? 'page' : undefined, onClick,
      }, h(Icon, { name: icon }), rail ? null : h('span', { className: 'lbl' }, label), extra)

      const rows = [row('home', 'Today', 'waiting', () => { if (openHome() && drawer) toggle() }, {
        on: atHome,
        extra: needsNow ? h('span', { className: 'dot', title: 'Something needs you now' }, h('span', { className: 'sr' }, ', needs you now')) : null,
      })]
      for (const v of VIEWS) {
        if (v.hidden) continue
        if (v.group) {
          if (rail) continue
          rows.push(h('button', { key: `g-${v.fold}`, type: 'button', className: 'row grp-row', 'aria-expanded': Boolean(open[v.fold]), onClick: () => flip(v.fold) },
            h(Icon, { name: v.icon }), h('span', { className: 'lbl' }, v.group), h('span', { className: open[v.fold] ? 'chev open' : 'chev' }, h(Icon, { name: 'chevron', size: 12 }))))
          continue
        }
        if (v.in && (rail || !open[v.in])) continue
        const key = KEY(v.id)
        rows.push(h('button', { key, type: 'button', className: `${active === key ? 'row on' : 'row'}${v.in ? ' sub' : ''}`, title: rail ? v.label : undefined, 'aria-current': active === key ? 'page' : undefined, onClick: () => go(key) },
          h(Icon, { name: v.icon }), rail ? null : h('span', { className: 'lbl' }, v.label), rail || !v.later ? null : h('span', { className: 'later' }, v.later)))
      }

      const bottom = []
      if (strip) {
        bottom.push(h('div', { key: 'strip', role: 'status', className: 'strip' },
          h('button', { type: 'button', className: 'row live', title: rail ? strip.text : undefined, onClick: () => go(KEY('running')) },
            h('span', { className: 'st running' }), rail ? null : h('span', { className: 'lbl' }, strip.text))))
      }
      if (system.length) {
        bottom.push(h('button', { key: 'system', type: 'button', className: 'row', title: rail ? 'System' : undefined, 'aria-expanded': systemOpen, onClick: () => setSystemOpen(!systemOpen) },
          h(Icon, { name: 'system' }), rail ? null : h('span', { className: 'lbl' }, 'System')))
        if (systemOpen) for (const e of system) {
          bottom.push(h('button', { key: `sys-${e.id}`, type: 'button', className: active === e.id ? 'row on sub' : 'row sub', title: rail ? e.label : undefined, onClick: () => go(e.id) },
            h(Icon, { name: 'chevron', size: 12 }), rail ? null : h('span', { className: 'lbl' }, e.label)))
        }
      }
      bottom.push(h('div', { key: 'settings' }, renderSlot ? renderSlot('sidebar.settings', { wide: !rail }) : null))

      return h('div', { className: rail ? 'hxa-col rail' : 'hxa-col', 'data-haxjobs': 'column' },
        h(Style),
        h('div', { className: 'head' },
          h('div', { className: 'logo', title: rail ? cfg.appName : undefined }, cfg.appName.charAt(0).toUpperCase()),
          rail ? null : h('span', { className: 'name' }, cfg.appName),
          rail ? null : h('button', { type: 'button', className: 'icon-btn', title: 'Fold the column', 'aria-label': 'Fold the column', onClick: toggle }, h(Icon, { name: 'fold' }))),
        rail ? h('button', { type: 'button', className: 'row', title: 'Open the column', 'aria-label': 'Open the column', onClick: toggle }, h(Icon, { name: 'fold' })) : null,
        h('div', { className: 'scroll' },
          h('nav', { 'aria-label': 'Places' }, rows),
          rail ? null : h('button', { key: 'chats', type: 'button', className: 'row grp-row', 'aria-expanded': open.chats, onClick: () => flip('chats') },
            h(Icon, { name: 'chat' }), h('span', { className: 'lbl' }, 'Chats'), h('span', { className: open.chats ? 'chev open' : 'chev' }, h(Icon, { name: 'chevron', size: 12 }))),
          !rail && open.chats ? [
            h('button', { key: 'new', type: 'button', className: 'row sub', disabled: !ready, title: ready ? 'A new chat with Hax' : 'Waiting for the workspace', onClick: () => newTask() }, h(Icon, { name: 'plus' }), h('span', { className: 'lbl' }, 'New chat')),
            h(Chats, { key: 'list', rows: chats.filter((r) => r.id !== home), rail, openChat, active }),
          ] : null),
        h('div', { className: 'bottom' }, bottom))
    }

    // ---- the pages (the frame's `main` seat, one key per view) ----

    function Ask({ ask, item }) {
      return ask ? h('button', { type: 'button', className: 'ask', title: 'Start a task with Hax on this', onClick: () => ask(item) }, 'Ask Hax') : null
    }

    function Step({ s, wait, ask }) {
      return h('div', { className: wait ? 'card wait' : 'card' },
        h('div', { className: 'crow' },
          h('div', { style: { minWidth: 0 } },
            h('div', { className: 'kind' }, s.state === 'replied' ? 'reply' : s.state === 'to_send' ? 'to send' : s.state),
            h('div', { className: 'title' }, humanise(s.app_id)),
            h('div', { className: 'line' }, s.step)),
          s.due ? h('span', { className: 'when' }, when(s.due)) : null,
          h(Ask, { ask, item: { kind: 'step', s } })))
    }

    function Waiting({ data, cfg, ask }) {
      const w = waiting({ next: data.next, brief: data.brief, held: cfg.held })
      if (!w.groups.length) return h('div', { className: 'empty' }, 'Nothing is waiting for you.')
      const out = []
      for (const g of w.groups) {
        const n = g.id === 'inbox' ? g.items[0].roles.length : g.id === 'mail' ? g.items[0].n : g.items.length
        out.push(h('div', { className: 'sec', key: `s-${g.id}` }, g.title, h('span', null, String(n))))
        if (g.id === 'replies') for (const s of g.items) out.push(h(Step, { key: s.app_id, s, wait: true, ask }))
        if (g.id === 'to_send') for (const s of g.items) out.push(h(Step, { key: s.app_id, s, ask }))
        if (g.id === 'inbox') out.push(h('div', { className: 'card', key: 'inbox' },
          h('div', { className: 'kind' }, 'Watch tower'),
          h('div', { className: 'title' }, `${g.items[0].roles.length} new roles not scored yet`),
          h('ul', { className: 'rows' }, g.items[0].roles.map((r, i) => h('li', { key: i }, h('b', null, r.company), r.role, h('span', { className: 'r' }, r.place), h(Ask, { ask, item: { kind: 'inbox', r } }))))))
        if (g.id === 'mail') out.push(h('div', { className: 'card', key: 'mail' },
          h('div', { className: 'kind' }, 'Mail'),
          h('div', { className: 'title' }, `${g.items[0].n} messages Hax could not place on its own`)))
        if (g.id === 'questions') for (const [i, q] of g.items.entries()) out.push(h('div', { className: 'card', key: `q${i}` },
          h('div', { className: 'crow' },
            h('div', { style: { minWidth: 0 } },
              h('div', { className: 'kind' }, q.app_id === 'handoff' ? 'From the last handoff' : humanise(q.app_id)),
              h('div', { className: 'title' }, q.text)),
            h(Ask, { ask, item: { kind: 'question', q } }))))
      }
      if (w.held.length) out.push(h('div', { className: 'held', key: 'held' },
        h('span', null, h('b', null, `In the bin, ${w.held.length}: `), cfg.held.map((r) => r.why).join('; '), '. Kept out of this list.')))
      return out
    }

    function StepList({ steps, empty, ask }) {
      if (!steps.length) return h('div', { className: 'empty' }, empty)
      return steps.map((s) => h(Step, { key: s.app_id, s, wait: s.state === 'replied', ask }))
    }

    function People({ people, ask }) {
      const list = people?.contacts ?? []
      if (!list.length) return h('div', { className: 'empty' }, 'No people yet.')
      return h('div', { className: 'card' }, h('ul', { className: 'rows' }, list.map((p) =>
        h('li', { key: p.id }, h('b', null, p.name || p.id), `${p.role ?? ''}${p.company ? `, ${p.company}` : ''}`, h('span', { className: 'r' }, p.stage), h(Ask, { ask, item: { kind: 'person', p } })))))
    }

    const SOON = /^(Today|Tomorrow|By midnight)/
    const partOfDay = (d = new Date()) => (d.getHours() < 12 ? 'Morning' : d.getHours() < 18 ? 'Afternoon' : 'Evening')
    const listOf = (names, n = 2) => (names.length ? `: ${names.slice(0, n).join(', ')}${names.length > n ? ` and ${names.length - n} more` : ''}` : '')

    function Consultation({ c, draft, done, setDone }) {
      const answered = done[c.id]
      const reply = (text, after) => { const ok = text ? draft(text) : true; setDone({ ...done, [c.id]: ok === false ? 'Hax is not ready yet; try again in a moment' : after }) }
      const cls = `c${answered ? ' done' : ''}${/^Overdue/.test(c.when ?? '') ? ' late' : ''}`
      return h('article', { className: cls, 'data-kind': c.kind },
        h('div', { className: SOON.test(c.when ?? '') ? 'when soon' : 'when' }, c.when ?? ''),
        h('div', null,
          h('div', { className: c.kind === 'get_ready' ? 'k ready' : 'k' }, c.kind_label),
          h('div', { className: 't' }, c.title),
          c.why ? h('div', { className: 'w', title: c.why }, c.why) : null,
          answered ? h('div', { className: 'd', role: 'status' }, answered)
            : h('div', { className: 'acts' },
              (c.answers ?? []).map((a, i) => h('button', { key: i, type: 'button', className: a.primary ? 'b p' : 'b s',
                onClick: () => reply(a.reply, a.reply ? 'In a chat with Hax, ready for you to send' : 'Back tomorrow') }, a.label)),
              c.kind === 'go_ahead' && c.app_id ? h('button', { type: 'button', className: 'b q', onClick: () => reply(`About ${c.app_id}, that's wrong: `, 'In a chat with Hax: say what is wrong') }, "That's wrong") : null)))
    }

    function Today({ t, draft, name }) {
      const [done, setDone] = React.useState({})
      const [open, setOpen] = React.useState(false)
      if (!t) return h('div', { className: 'empty' }, 'Reading today...')
      const all = t.consultations.length + t.more_total
      const r = t.report
      const replyBits = [r.replies.interviews.length && `${r.replies.interviews.length} interview${r.replies.interviews.length > 1 ? 's' : ''}`,
        r.replies.tasks.length && `${r.replies.tasks.length} task${r.replies.tasks.length > 1 ? 's' : ''}`,
        r.replies.rejections.length && `${r.replies.rejections.length} no`, r.replies.acknowledged.length && `${r.replies.acknowledged.length} received`].filter(Boolean)
      const sheet = (list) => h('section', { className: 'sheet' }, list.map((c) => h(Consultation, { key: c.id, c, draft, done, setDone })))
      return h('div', { className: 'today' },
        h('div', { className: 'hi' }, `${partOfDay()}${name ? `, ${name}` : ''}.`),
        h('p', { className: 'lead' }, all ? `${all} thing${all > 1 ? 's' : ''} need${all > 1 ? '' : 's'} you.` : 'Nothing needs you right now.'),
        t.consultations.length ? sheet(t.consultations) : null,
        t.more.length ? h('button', { type: 'button', className: 'fold', 'aria-expanded': open, onClick: () => setOpen(!open) }, `${t.more_total} more, less urgent`) : null,
        open ? sheet(t.more) : null,
        h('section', { className: 'rep', 'aria-label': 'Since yesterday' },
          h('h2', null, 'Since yesterday'),
          h('ul', null,
            h('li', null, h('b', null, String(r.roles.found)), `new roles, ${r.roles.fit.length} fit${listOf(r.roles.fit)}`),
            h('li', null, h('b', null, String(r.replies.total)), `replies${replyBits.length ? `: ${replyBits.join(', ')}` : ''}`),
            t.next.length ? h('li', null, h('b', null, 'Next'), t.next.join('; ')) : null)),
        h('p', { className: 'stand' }, `${t.standing.waiting} applications out and waiting. ${t.standing.replied} replies to act on.`))
    }

    // ---- 017g S1: the pins, above the composer of the home chat ----

    const URGENCY_WORD = { now: 'needs you now', soon: 'coming up', later: 'when you can' }

    function Pin({ c, send, later, sent, at, focus, show, noLater = false }) {
      const done = sent[c.id]
      const answers = (c.answers ?? []).filter((a) => a.reply || (c.urgency !== 'now' && !noLater))
      const canLater = c.urgency !== 'now' && !noLater
      return h('article', { className: `pin ${c.urgency}${done ? ' done' : ''}`, 'data-pin': at, tabIndex: -1, ref: focus, 'aria-labelledby': `pin-t-${c.id}` },
        h('div', { className: 'pk' },
          c.when ? h('span', { className: 'pw' }, c.when) : null,
          h('span', { className: 'kl' }, c.kind_label),
          URGENCY_WORD[c.urgency] ? h('span', { className: 'sr' }, `, ${URGENCY_WORD[c.urgency]}`) : null),
        h('div', { className: 'pt', id: `pin-t-${c.id}` }, c.title),
        c.why ? h('div', { className: 'py' }, c.why) : null,
        isRoleId(c.app_id) ? h('button', { type: 'button', className: 'b look', 'data-look': '1', 'aria-label': `Look at ${c.title} beside the chat`,
          onClick: () => show({ app_id: c.app_id, title: c.title, kind: c.kind }) }, 'Look at it') : null,
        done ? h('div', { className: 'pd', role: 'status' }, done)
          : answers.length || canLater
            ? h('div', { className: 'pa' },
              answers.map((a, i) => h('button', { key: i, type: 'button', className: a.primary ? 'b p' : 'b', 'data-primary': a.primary ? '1' : undefined,
                onClick: () => (a.reply ? send(c, a.reply) : later(c)) }, a.label)),
              canLater && !answers.some((a) => !a.reply) ? h('button', { type: 'button', className: 'b', onClick: () => later(c) }, 'Later') : null)
            : null)
    }

    /** Focuses a pin and scrolls only the pin list to it, so the conversation above keeps its place. */
    function focusPin(el) {
      if (!el) return
      el.focus({ preventScroll: true })
      const box = el.closest('.hxa-pins')
      if (!box) return
      const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop
      if (top < box.scrollTop) box.scrollTop = top - 8
      else if (top + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top + el.offsetHeight - box.clientHeight + 8
    }

    function Pins({ sessionId, inputActions, useCampaign, useHome, isHome: home, answer, reload, show }) {
      const data = useCampaign((s) => s)
      if (typeof useHome === 'function') useHome((x) => x)
      const [sent, setSent] = React.useState({})
      const [hidden, setHidden] = React.useState({})
      const [open, setOpen] = React.useState(false)
      // Owner, 2026-12-03: "always fold the pins". They open folded to one line so the thread keeps the room.
      const [expanded, setExpanded] = React.useState(false)
      // After folding, focus goes to "Show them", so a keyboard user does not lose their place.
      const showBtn = React.useRef(null)
      const refold = React.useRef(false)
      React.useEffect(() => { if (refold.current && showBtn.current) { refold.current = false; showBtn.current.focus() } })
      const foldUp = () => { refold.current = true; setExpanded(false) }
      const refs = React.useRef([])
      const mine = home(sessionId)
      React.useEffect(() => {
        if (!mine || typeof document === 'undefined') return undefined
        const onKey = (e) => {
          if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
          const t = e.target
          if (/^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName ?? '') || t?.isContentEditable) return
          const box = document.querySelector('[data-conversation-region] [contenteditable="true"], [data-conversation-region] textarea')
          if (box) { e.preventDefault(); box.focus() }
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
      }, [mine])
      if (!mine) return null
      if (data.error && !data.today) {
        return h('section', { className: 'hxa-pins', 'aria-label': 'Needs you' }, h(Style),
          h('p', { className: 'lead' }, 'Could not read your search.'),
          h('button', { type: 'button', className: 'b', onClick: reload }, 'Try again'))
      }
      if (!data.today) return h('section', { className: 'hxa-pins', 'aria-label': 'Needs you', 'aria-busy': 'true' }, h(Style), h('p', { className: 'lead' }, 'Reading your search...'))
      const v = pinsView(data.today)
      const send = (c, text) => { if (answer(inputActions, c.id, text)) setSent({ ...sent, [c.id]: 'Sent to Hax' }) }
      const later = (c) => setHidden({ ...hidden, [c.id]: true })
      const shown = [...v.pins, ...(open ? v.more : [])].filter((c) => !hidden[c.id])
      refs.current = []
      const onKey = (e) => {
        const t = e.target
        if (/^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName ?? '') || t?.isContentEditable) return
        const at = refs.current.findIndex((el) => el && el.contains(t))
        if (e.key === 'j' || e.key === 'k') {
          const next = Math.max(0, Math.min(refs.current.length - 1, (at < 0 ? -1 : at) + (e.key === 'j' ? 1 : -1)))
          focusPin(refs.current[next]); e.preventDefault()
        } else if (e.key === 'Enter' && at >= 0 && t === refs.current[at]) {
          refs.current[at].querySelector('[data-primary]')?.click(); e.preventDefault()
        } else if (e.key === 'o' && at >= 0 && t === refs.current[at]) {
          refs.current[at].querySelector('[data-look]')?.click(); e.preventDefault()
        }
      }
      const next = pinsFolded(v)
      if (!expanded) {
        return h('section', { className: 'hxa-pins folded', 'aria-label': 'Needs you' },
          h(Style),
          h('div', { className: 'fl' },
            h('div', { className: 'ft' },
              h('h2', { className: 'hi' }, `${v.greeting} ${v.lead}`),
              next ? h('p', { className: 'lead' }, next) : null),
            next ? h('button', { type: 'button', className: 'b', ref: showBtn, 'aria-expanded': false, 'aria-controls': 'hxa-pin-list', onClick: () => setExpanded(true) }, 'Show them') : null))
      }
      const fold = (e) => { if (e.key === 'Escape') { e.preventDefault(); foldUp() } else onKey(e) }
      return h('section', { className: 'hxa-pins', 'aria-label': 'Needs you', onKeyDown: fold },
        h(Style),
        h('div', { className: 'fl' },
          h('div', { className: 'ft' },
            h('h2', { className: 'hi' }, v.greeting),
            h('p', { className: 'lead' }, v.lead)),
          h('button', { type: 'button', className: 'b', 'aria-expanded': true, 'aria-controls': 'hxa-pin-list', onClick: foldUp }, 'Fold')),
        h('div', { className: 'list', id: 'hxa-pin-list' }, shown.map((c, i) => h(Pin, { key: c.id, c, send, later, sent, show: show ?? (() => false), at: i, focus: (el) => { refs.current[i] = el } }))),
        v.more.length ? h('button', { type: 'button', className: 'fold', 'aria-expanded': open, onClick: () => setOpen(!open) },
          open ? 'Show fewer' : `${data.today.more_total} more, less urgent`) : null)
    }

    /** Inline bold only; everything else is plain text. */
    const inline = (text) => String(text).split(/(\*\*.+?\*\*|`[^`]+`)/g).filter(Boolean).map((part, i) => (
      part.startsWith('**') && part.endsWith('**') && part.length > 4 ? h('strong', { key: i }, part.slice(2, -2))
        : part.startsWith('`') && part.endsWith('`') && part.length > 2 ? h('code', { key: i }, part.slice(1, -1)) : part))

    function Paper({ text }) {
      const out = []
      let list = null
      mdBlocks(text).forEach((b, i) => {
        if (b.t === 'li') { if (!list) { list = []; out.push(h('ul', { key: `u${i}` }, list)) } list.push(h('li', { key: i }, inline(b.text))); return }
        list = null
        if (b.t === 'table') {
          const [head, ...rows] = b.rows
          out.push(h('div', { key: i, className: 'tw', tabIndex: 0, role: 'region', 'aria-label': 'Table' }, h('table', null,
            h('thead', null, h('tr', null, head.map((c, j) => h('th', { key: j, scope: 'col' }, inline(c))))),
            h('tbody', null, rows.map((r, k) => h('tr', { key: k }, r.map((c, j) => h('td', { key: j }, inline(c)))))))))
          return
        }
        out.push(b.t === 'h' ? h(`h${Math.min(6, b.level + 2)}`, { key: i }, inline(b.text)) : h('p', { key: i }, inline(b.text)))
      })
      return h('div', { className: 'paper' }, out)
    }

    // 017g S2: the canvas, a tab of DSH's right panel. It reads one role's papers and shows one at a time.
    function Canvas({ useCanvas, useTabInfo, step, returnFocus: giveBack }) {
      const stack = useCanvas((x) => x)
      const tabInfo = typeof useTabInfo === 'function' ? useTabInfo() : null
      const item = stack.at(-1)
      const id = item?.app_id
      const [state, setState] = React.useState({})
      const [pick, setPick] = React.useState(null)
      // After Back, focus goes to the heading of what is now shown, so a keyboard user keeps their place.
      const head = React.useRef(null)
      const refocus = React.useRef(false)
      React.useEffect(() => { if (refocus.current && head.current) { refocus.current = false; head.current.focus() } })
      const load = () => {
        if (!id) return
        setState({ loading: true })
        fetch(`/haxjobs/read?q=role&app=${encodeURIComponent(id)}`, { cache: 'no-store' })
          .then((r) => r.json())
          .then((j) => setState(j.ok ? { data: j.data, id } : { error: j.error ?? 'error', id }))
          .catch((error) => setState({ error: String(error), id }))
      }
      React.useEffect(() => { setPick(null); load() }, [id])
      const closeTab = () => { try { tabInfo?.tab?.actions?.close?.() } catch {} giveBack?.() }
      const back = () => { if (stack.length > 1) { refocus.current = true; step({ back: true }) } else { step({ close: true }); closeTab() } }
      const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back() } }
      if (!item) return h('section', { className: 'hxa-canvas', 'aria-label': 'Beside the chat' }, h(Style), h('p', { className: 'quiet' }, 'Press "Look at it" on a pin in Today to see that role here.'))
      const papers = state.id === id ? paperOrder(item.kind, state.data?.papers ?? []) : []
      const shown = papers.find((p) => p.name === pick) ?? papers[0]
      return h('section', { className: 'hxa-canvas', 'aria-label': `${item.title ?? 'Role'}, beside the chat`, onKeyDown: onKey },
        h(Style),
        h('div', { className: 'top' },
          h('h2', { className: 'ct', tabIndex: -1, ref: head }, item.title ?? humanise(id)),
          h('div', { className: 'acts' },
            stack.length > 1 ? h('button', { type: 'button', className: 'b', onClick: back }, 'Back') : null,
            h('button', { type: 'button', className: 'b', onClick: () => { step({ close: true }); closeTab() } }, 'Close'))),
        state.loading || state.id !== id ? h('p', { className: 'quiet', 'aria-busy': 'true' }, 'Reading the papers...')
          : state.error ? h('div', { role: 'alert' }, h('p', { className: 'quiet' }, 'Could not read this role.'), h('button', { type: 'button', className: 'b', onClick: load }, 'Try again'))
            : !papers.length ? h('p', { className: 'quiet' }, 'Nothing written for this role yet.')
              : h(React.Fragment, null,
                h('div', { className: 'papers', role: 'group', 'aria-label': 'Papers' }, papers.map((p) => h('button', { key: p.name, type: 'button', className: 'b', 'aria-pressed': p === shown, onClick: () => setPick(p.name) }, p.label))),
                h('article', { className: 'sheet', tabIndex: 0, 'aria-label': shown.label }, h(Paper, { text: shown.text }),
                  shown.cut ? h('p', { className: 'quiet' }, 'This paper is long; the rest is in the role folder.') : null)))
    }

    // 017g S3: the roles a reply names, drawn under it from the search's own data.
    const STATE_LABEL = { to_send: 'Ready to go', waiting: 'Sent, waiting', replied: 'They replied', saved: 'Kept for later', held: 'In the bin' }
    function Cards({ turn, useChat, useCampaign, inputActions, answer, show }) {
      let nodes
      try { nodes = typeof useChat === 'function' ? useChat((x) => x?.legacy?.nodes) : undefined } catch { nodes = undefined }
      const data = useCampaign((x) => x)
      const [sent, setSent] = React.useState({})
      const [hidden, setHidden] = React.useState({})
      if (turn?.status !== 'closed' || !Array.isArray(nodes)) return null
      const cards = roleCards(turnText(nodes, turn.turn), data).filter((c) => !hidden[c.id])
      if (!cards.length) return null
      const send = (c, text) => { if (answer(inputActions, c.id, text)) setSent({ ...sent, [c.id]: 'Sent to Hax' }) }
      const later = (c) => setHidden({ ...hidden, [c.id]: true })
      return h('section', { className: 'hxa-cards', 'aria-label': cards.length === 1 ? 'The role this reply names' : 'The roles this reply names' },
        h(Style),
        cards.map((c, i) => {
          const shown = c.answers?.length
            ? { ...c, urgency: urgency(c) }
            : { ...c, urgency: 'later', kind_label: c.kind_label ?? STATE_LABEL[c.state] ?? 'In your search', why: c.why ?? (c.step ? humanStep(c.step) : null) }
          return h(Pin, { key: c.id, c: shown, send, later, sent, show: show ?? (() => false), at: `card-${i}`, focus: () => {}, noLater: !c.answers?.length })
        }))
    }

    function Body({ view, data, cfg, ask, draft }) {
      if (view.id === 'today') return h(Today, { t: data.today, draft: draft ?? (() => false), name: data.today?.person ?? null })
      const steps = data.next?.steps ?? []
      if (view.later) return h('div', { className: 'empty' }, `${view.label} arrives with Plan ${view.later}.`)
      if (view.id === 'waiting') return h(Waiting, { data, cfg, ask })
      if (view.id === 'people') return h(People, { people: data.people, ask })
      if (view.id === 'replies') return h(StepList, { steps: steps.filter((s) => s.state === 'replied'), empty: 'No replies waiting.', ask })
      if (view.id === 'sent') return h(StepList, { steps: steps.filter((s) => s.state === 'waiting'), empty: 'Nothing sent is waiting for a reply.', ask })
      if (view.id === 'held') return h(StepList, { steps: steps.filter((s) => isHeld(s, cfg.held)), empty: 'The bin is empty.', ask })
      if (view.id === 'roles') return h(StepList, { steps: steps.filter((s) => !isHeld(s, cfg.held)), empty: 'No roles in flight.', ask })
      return null
    }

    function Page({ view, useCampaign, reload, ask, draft }) {
      const data = useCampaign((s) => s)
      const cfg = config()
      React.useEffect(() => { if (typeof document !== 'undefined') document.title = `${view.label} · ${cfg.appName}` }, [view.id])
      const c = data.next ? counts({ next: data.next, brief: data.brief, people: data.people, held: cfg.held, today: data.today }) : {}
      const body = data.error && !data.next ? h('div', { className: 'err' }, `Could not read your search: ${data.error}`)
        : !data.next ? h('div', { className: 'empty' }, 'Reading your search...')
          : h(Body, { view, data, cfg, ask, draft })
      const at = data.at ? `Read ${data.at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''
      return h('div', { className: 'hxa', 'data-haxjobs': `page-${view.id}` },
        h(Style),
        h('div', { className: 'top' },
          h('h1', null, view.label),
          view.id === 'waiting' && c.waiting !== undefined ? h('span', { className: 'sub' }, `${c.waiting} things, most urgent first`) : null,
          h('span', { className: 'at' }, data.loading ? 'Reading...' : at),
          h('button', { type: 'button', className: 'icon-btn', title: 'Read again', 'aria-label': 'Read again', onClick: reload }, h(Icon, { name: 'refresh' }))),
        h('div', { className: 'list' }, h('div', { className: 'wrap' }, body)))
    }

    // ---- 017i: the Register window. The rail, the Hax line, the four pages we own, and the sheet. ----

    const THEME_KEY = 'haxjobs.theme.v1'
    const readTheme = () => { try { return globalThis.localStorage?.getItem(THEME_KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' } }
    const themeStore = createStore(readTheme())
    try { globalThis.document?.documentElement?.setAttribute('data-hx-theme', readTheme()) } catch {}
    function setTheme(next) {
      if (next !== 'light' && next !== 'dark') return
      themeStore.set(next)
      try { globalThis.localStorage?.setItem(THEME_KEY, next) } catch {}
      try { globalThis.document?.documentElement?.setAttribute('data-hx-theme', next) } catch {}
    }

    const PLACES = [
      { id: 'today', label: 'Today', icon: 'today' },
      { id: 'search', label: 'Your search', icon: 'search' },
      { id: 'you', label: 'You', icon: 'you' },
      { id: 'plan', label: 'Plan', icon: 'plan' },
      { id: 'talk', label: 'Talk to Hax', icon: 'talk' },
    ]

    // One stroke family, 1.5 px, round joins (the mockup's icons).
    const ICON_PATHS = {
      today: [['circle', { cx: 10, cy: 10, r: 6.5 }], ['path', { d: 'M10 6.5V10l2.5 1.5' }]],
      search: [['path', { d: 'M3.5 6.5V15a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1H10L8.5 5h-4a1 1 0 0 0-1 1.5z' }]],
      you: [['circle', { cx: 10, cy: 7, r: 3 }], ['path', { d: 'M4 16.5c.8-3 3.2-4.5 6-4.5s5.2 1.5 6 4.5' }]],
      plan: [['rect', { x: 3.5, y: 4.5, width: 13, height: 12, rx: 1 }], ['path', { d: 'M3.5 8.5h13M7 3v3M13 3v3' }]],
      talk: [['path', { d: 'M4 5.5h12M4 9.5h12M4 13.5h7' }]],
      plus: [['path', { d: 'M10 5v10M5 10h10' }]],
      chev: [['path', { d: 'M7.5 5l5 5-5 5' }]],
      clock: [['circle', { cx: 10, cy: 10, r: 6.5 }], ['path', { d: 'M10 6.5V10l2.5 1.5' }]],
      tick: [['path', { d: 'M4.5 10.5l3.5 3.5 7.5-8' }]],
      close: [['path', { d: 'M5 5l10 10M15 5L5 15' }]],
      doc: [['path', { d: 'M6 3.5h6l3 3V16a.5.5 0 0 1-.5.5h-8.5a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5z' }], ['path', { d: 'M12 3.5V7h3' }]],
    }
    function Icon({ name }) {
      const parts = ICON_PATHS[name] ?? []
      return h('svg', { viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        parts.map(([tag, attrs], i) => h(tag, { key: i, ...attrs })))
    }

    /** Open consultations today, including the ones `hj today` folded into `more`. */
    /** What needs the person: every consultation (more_total counts the ones past the first four, shown or not), less what they answered today. */
    function openCount(today, sent = loadSent()) {
      if (!today) return 0
      const shown = [...(today.consultations ?? []), ...(today.more ?? [])]
      const total = (today.consultations?.length ?? 0) + (today.more_total ?? today.more?.length ?? 0)
      return Math.max(0, total - shown.filter((c) => sent?.[c.id]).length)
    }

    /** A role id as a title: the date dropped, the trailing code or number dropped, the first letter capital. */
    function roleTitle(appId) {
      const words = String(appId ?? '').replace(/^\d{4}-\d{2}-\d{2}-/, '').split('-').filter(Boolean)
      while (words.length > 1 && /^[a-z]{0,2}\d{2,}$/i.test(words.at(-1))) words.pop()
      const text = words.join(' ')
      return text ? text[0].toUpperCase() + text.slice(1) : ''
    }

    /** A role's real name from the timeline index, or its id in words. */
    function roleName(id, index) {
      const r = index?.[id]
      if (r?.company && r?.role) return `${r.company}, ${r.role}`
      return roleTitle(id)
    }

    // What each kind of consultation means, in the app's own words. Not data: it explains the kind.
    const KIND_WHY = {
      your_turn: 'Only you can do this. Everything else is ready.',
      get_ready: 'Hax prepared this for your meeting.',
      go_ahead: 'Hax needs your word before this goes out.',
      tell_me: 'Hax needs a fact only you know.',
      news: 'Something came back from an application.',
      is_this_right: 'Hax guessed this and wants your word.',
      thats_wrong: 'A correction Hax kept.',
    }

    // The answers sent from Today, kept for the day so a reload does not ask the same question again.
    const SENT_KEY = 'haxjobs.sent.v1'
    const todayKey = () => new Date().toISOString().slice(0, 10)
    function loadSent() {
      try {
        const raw = JSON.parse(globalThis.localStorage?.getItem(SENT_KEY) ?? '{}')
        const day = todayKey()
        return Object.fromEntries(Object.entries(raw).filter(([, at]) => String(at).startsWith(day)))
      } catch { return {} }
    }
    function markSent(id) {
      const next = { ...loadSent(), [id]: new Date().toISOString() }
      try { globalThis.localStorage?.setItem(SENT_KEY, JSON.stringify(next)) } catch {}
      return next
    }
    function unmarkSent(id) {
      const next = { ...loadSent() }
      delete next[id]
      try { globalThis.localStorage?.setItem(SENT_KEY, JSON.stringify(next)) } catch {}
      return next
    }

    // 017k: what an operation run from a card did, kept for the day like the sent marks: an instant one's words and
    // undo, a task's chat. The operation itself is hj's; this only remembers what the card shows.
    const OPS_KEY = 'haxjobs.ops.v1'
    function loadOps() {
      try {
        const raw = JSON.parse(globalThis.localStorage?.getItem(OPS_KEY) ?? '{}')
        const day = todayKey()
        return Object.fromEntries(Object.entries(raw).filter(([, o]) => String(o?.at ?? '').startsWith(day)))
      } catch { return {} }
    }
    function keepOp(id, value) {
      const next = { ...loadOps() }
      if (value) next[id] = { ...value, at: new Date().toISOString() }
      else delete next[id]
      try { globalThis.localStorage?.setItem(OPS_KEY, JSON.stringify(next)) } catch {}
      return next
    }
    /** POST /haxjobs/op: run an operation ({ op, app_id }) or stop a task ({ stop }). */
    async function callOp(body) {
      const res = await globalThis.fetch('/haxjobs/op', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(body),
      })
      const out = await res.json().catch(() => ({}))
      if (!res.ok || out.ok === false) throw Object.assign(new Error(out.error || `the operation did not run (${res.status})`), { status: res.status, ...out })
      return out
    }

    /** The one write: the answer is the client's message to the agent that owns the home chat. */
    async function sendToHax(sessionId, text) {
      const res = await globalThis.fetch('/haxjobs/answer', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ ...(sessionId ? { sessionId } : {}), text }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok || body.ok === false) throw Object.assign(new Error(body.error || `the answer did not send (${res.status})`), { status: res.status })
      return body
    }
    /** Plan 018 slice 4: the empty chat's first message, from the fork's composer, starts the home chat and opens it. */
    function listenStartChat() {
      if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return () => {}
      const onStart = (e) => {
        const text = String(e?.detail?.text ?? '').trim()
        if (!text || typeof e.detail.respond !== 'function') return
        e.detail.respond(postAnswer(homeId() ?? null, text).then((body) => { if (body?.sessionId) openChat(body.sessionId); return body }))
      }
      window.addEventListener('haxjobs:start-chat', onStart)
      return () => window.removeEventListener('haxjobs:start-chat', onStart)
    }
    async function postAnswer(sessionId, text) {
      const body = await sendToHax(sessionId, text)
      // A session made for this answer becomes the home chat, so Talk opens it next time.
      if (body.sessionId) stash.set(body.sessionId)
      return body
    }

    /** A next step as one short line for the aside: no app id, no ISO time, no parenthetical. */
    function shortStep(step) {
      let t = String(step ?? '').replace(/^[A-Za-z_]+:\s*/, '')
      t = t.replace(/\([^)]*\)/g, ' ')
      t = t.replace(/\b(by|on)\s+\d{4}-\d{2}-\d{2}(T[\d:]+Z?)?/ig, ' ')
      t = t.replace(/\b\d{4}-\d{2}-\d{2}(T[\d:]+Z?)?/g, ' ')
      t = t.split('. ')[0]
      const colon = t.indexOf(': ')
      if (colon > 0 && colon < 70) t = t.slice(0, colon)
      t = t.replace(/\s{2,}/g, ' ').replace(/[\s,;:]+$/, '').trim()
      if (t.length > 92) t = `${t.slice(0, 89).trimEnd()}…`
      return t ? t[0].toUpperCase() + t.slice(1) : ''
    }

    /** The report's sentence, from the real counts. */
    function reportText(report) {
      if (!report) return 'I am still reading your search.'
      const roles = report.roles ?? {}
      const replies = report.replies ?? {}
      const bits = []
      if (roles.found) bits.push(`read ${roles.found} new advert${roles.found === 1 ? '' : 's'}`)
      const scored = (roles.fit?.length ?? 0) + (roles.maybe ?? 0) + (roles.passed ?? 0)
      if (scored) bits.push(`scored ${scored}`)
      if (report.sent?.length) bits.push(`sent ${report.sent.length}`)
      const kinds = []
      if (replies.interviews?.length) kinds.push(`${replies.interviews.length} interview${replies.interviews.length === 1 ? '' : 's'}`)
      if (replies.rejections?.length) kinds.push(`${replies.rejections.length} no${replies.rejections.length === 1 ? '' : 'es'}`)
      if (replies.tasks?.length) kinds.push(`${replies.tasks.length} task${replies.tasks.length === 1 ? '' : 's'}`)
      const replyText = replies.total ? `${replies.total} repl${replies.total === 1 ? 'y' : 'ies'} came in${kinds.length ? ` (${kinds.join(', ')})` : ''}` : ''
      if (!bits.length && !replyText) return 'Nothing new since you last looked. I am still reading.'
      if (!bits.length) return `${replyText[0].toUpperCase()}${replyText.slice(1)}.`
      return `I ${bits.join(', ')}${replyText ? `, and ${replyText}` : ''}.`
    }

    function HxStyleTag() { return h('style', null, HX_CSS) }

    /** The page frame every page we own shares: the Hax line, then the page in a scroll area. */
    function HxPage({ id, useTheme, useSessions, useWorkspaces, useSessionStatus, select, children }) {
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      return h('div', { className: 'hx-theme hx-root', 'data-theme': theme, 'data-page': id },
        h(HxStyleTag),
        h(HaxLine, { useSessions, useWorkspaces, useSessionStatus, onWatch: () => select(KEY('running'), {}) }),
        h('div', { className: 'hx-scroll' }, h('div', { className: 'hx-page' }, children)))
    }

    // 017i S2 on Talk: the chat's header is a single seat; this one keeps the shipped leading label and session header
    // and puts the live Hax line above them, so the line is at the top of every place.
    function TalkHeader({ renderSlot, useTheme, useSessions, useWorkspaces, useSessionStatus, select }) {
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      return h('div', { className: 'hx-theme hx-talk-head', 'data-theme': theme },
        h(HxStyleTag),
        h(HaxLine, { useSessions, useWorkspaces, useSessionStatus, onWatch: () => select(KEY('running'), {}) }),
        h('div', { className: 'hx-talk-headbar' },
          renderSlot ? renderSlot('conversation.header.leading', {}) : null,
          renderSlot ? renderSlot('conversation.session.header', {}) : null))
    }

    function HaxLine({ useSessions, useWorkspaces, useSessionStatus, onWatch }) {
      const list = useSessions ? useSessions((s) => s) : null
      const statuses = useSessionStatus ? useSessionStatus((s) => s) : null
      const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null
      const rows = chatRows({ list, workspaces, statuses, workspace: config().workspace })
      const strip = liveStrip(rows)
      const text = strip ? strip.text.replace(/^Hax is working: /, '') : 'Reading your search'
      return h('div', { className: `hx-line${strip ? ' live' : ''}` },
        h('button', { type: 'button', className: 'hx-line-btn', onClick: onWatch, 'aria-label': 'Watch Hax work' },
          config().brand?.mark
            ? h('span', { className: 'hx-box hx-line-box', 'data-live': strip ? '' : undefined, 'aria-hidden': 'true', dangerouslySetInnerHTML: { __html: config().brand.mark } })
            : h('span', { className: 'hx-pulse', 'aria-hidden': 'true' }),
          h('span', { className: 'hx-who' }, 'Hax'),
          h('span', { className: 'hx-what' }, text),
          h('span', { className: 'hx-watch' }, 'Watch ', h(Icon, { name: 'chev' }))))
    }

    const J_CSS = `
.hx-theme{--hax:#1C9CE5;--hax-ink:#6cc3f2;--hax-soft:rgba(28,156,229,.14)}
.hx-theme[data-theme="light"]{--hax:#1C9CE5;--hax-ink:#0f6aa3;--hax-soft:rgba(28,156,229,.1)}
.hx-box svg,.hx-logo svg{display:block;width:100%;height:100%}
.hx-logo svg{height:32px;width:auto}
.hx-line-box{width:22px;height:22px;flex:none;display:inline-block}
.hx-hero-head{display:inline-flex;align-items:center;gap:14px}
.hx-hero-title{font-family:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;font-size:30px;font-weight:600;letter-spacing:.005em;color:var(--dsw-alias-label-primary,#ebe7da)}
.hx-rail{container-type:inline-size}
.hx-brand-box{display:none;flex:none;width:26px;height:26px}
@container (max-width:150px){.hx-rail .hx-nav{justify-content:center;padding:0;gap:0}.hx-rail .hx-nav > span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}.hx-rail .hx-account{margin:0 0 var(--s3);display:flex;justify-content:center}.hx-rail .hx-foot{padding:var(--s3) 0}.hx-rail .hx-logo{display:none}.hx-rail .hx-brand-box{display:inline-block}.hx-rail .hx-brand{justify-content:center;padding:0 0 var(--s6);margin:0 calc(-1 * var(--s3))}.hx-rail .hx-foot-text{display:none}}
@media (prefers-reduced-motion:no-preference){
.hx-box[data-live] svg circle[fill="#fff"]{animation:hx-scan 1.8s ease-in-out infinite}
.hj-tool[data-state="running"] .hj-dot{animation:hj-pulse 1s ease-in-out infinite}
}
@keyframes hx-scan{0%,100%{transform:translateX(0)}50%{transform:translateX(86px)}}
@keyframes hj-pulse{0%,100%{opacity:1}50%{opacity:.35}}
.hx-rail .hx-brand{display:flex;align-items:center;gap:var(--s2);padding:0 var(--s3) var(--s6);min-height:28px}
.hx-theme.hj-tool{font-size:13px;line-height:24px;color:var(--muted);margin:0;font-family:var(--dsw-font-family,inherit)}
.hx-theme .hj-tool-row{display:flex;align-items:center;gap:8px;width:100%;min-height:24px;padding:0 6px;font-size:13px;line-height:24px;border:0;border-radius:6px;background:transparent;color:inherit;text-align:left}
.hj-tool-row:hover{background:var(--hax-soft)}
.hj-dot{width:7px;height:7px;border-radius:50%;flex:none;background:var(--line-2)}
.hj-tool[data-write] .hj-dot{background:var(--hax)}
.hj-tool[data-state="error"] .hj-dot{background:var(--due)}
.hj-say{color:var(--ink);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hj-tool:not([data-write]) .hj-say{color:var(--muted)}
.hj-state{margin-left:auto;padding-left:12px;font-size:12px;color:var(--faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:50%}
.hj-tool[data-state="error"] .hj-state{color:var(--due)}
.hj-tag{font-size:11px;padding:0 6px;border:1px solid var(--line-2);border-radius:999px;color:var(--faint)}
.hj-detail{margin:2px 0 8px 23px;padding:8px 12px;border-left:2px solid var(--line-2);display:grid;gap:8px;font-size:12px}
.hj-detail dl{display:grid;grid-template-columns:max-content 1fr;gap:2px 12px;margin:0}
.hj-detail dt{color:var(--faint)}.hj-detail dd{margin:0;color:var(--ink);word-break:break-word}
.hj-detail pre{margin:0;white-space:pre-wrap;word-break:break-word;max-height:260px;overflow:auto;font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--muted)}
.hx-theme.hj-receipt{margin:10px 0 2px;font-family:var(--dsw-font-family,inherit);padding:10px 14px;border:1px solid var(--line);border-left:3px solid var(--hax);border-radius:0 8px 8px 0;background:var(--raised);display:grid;gap:6px;font-size:13px;color:var(--ink)}
.hj-receipt ul{display:grid;gap:4px}
.hj-receipt li{display:flex;gap:12px;align-items:baseline}
.hj-receipt li::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--hax);flex:none;transform:translateY(-2px)}
.hj-objects{display:grid;gap:10px;margin:10px 0}
.hx-theme .hj-role{font-family:var(--dsw-font-family,inherit);font-size:14px;border:1px solid var(--line-2);border-radius:10px;background:var(--raised);padding:14px 16px;display:grid;gap:8px;color:var(--ink)}
.hj-role header{display:grid;gap:2px}
.hj-role-title{margin:0;font-family:var(--serif);font-size:18px;font-weight:600;line-height:1.3}
.hj-stands{display:flex;align-items:center;gap:8px;font-size:14px}
.hj-stands-dot{width:8px;height:8px;border-radius:50%;background:var(--brass)}
.hj-stands-dot[data-event="application/submitted"],.hj-stands-dot[data-event="response/received"]{background:var(--ok)}
.hj-stands-dot[data-event="hold/set"],.hj-stands-dot[data-event="outcome/recorded"]{background:var(--faint)}
.hj-next{font-size:14px;color:var(--muted)}
.hj-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.hj-actions .hx-btn{min-height:36px;padding:0 14px;font-size:14px}
.hx-theme.hj-choice{font-family:var(--dsw-font-family,inherit);margin:10px 0;padding:14px 16px;border:1px solid var(--line-2);border-radius:10px;background:var(--raised);display:grid;gap:10px;color:var(--ink)}
.hj-choice-q{font-family:var(--serif);font-size:17px;line-height:1.4}
.hj-err{color:var(--due);font-size:13px}
.hx-theme.hj-obj-wait{margin:10px 0;padding:12px 16px;border:1px dashed var(--line-2);border-radius:10px;color:var(--faint);font-size:13px}
.hj-raw{white-space:pre-wrap}
`
    // Plan 029 C1: the window is a sidebar of places and conversations, shaped like Claude's. It holds no roles and
    // no lines of work (owner, 11 December). The frame's sidebar seat; folded to a narrow rail, it keeps the icons.

    const PINS_KEY = 'haxjobs.pins.v1'

    /** The pinned session ids this browser keeps, newest first, at most twelve. */
    function loadPins() {
      try { const v = JSON.parse(globalThis.localStorage?.getItem(PINS_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 12) : [] } catch { return [] }
    }
    function savePins(next) {
      try { globalThis.localStorage?.setItem(PINS_KEY, JSON.stringify(next)) } catch {}
    }
    /** Pinning adds or removes one session id; the newest pin is first. */
    function togglePinList(pins, id) {
      return pins.includes(id) ? pins.filter((x) => x !== id) : [id, ...pins].slice(0, 12)
    }
    /** The sidebar's two groups: the pinned chats in pin order, then the rest newest first. */
    function sidebarChats(rows, pins = [], limit = 12) {
      const by = new Map((rows ?? []).map((r) => [r.id, r]))
      const pinned = (pins ?? []).map((id) => by.get(id)).filter(Boolean)
      const recents = (rows ?? []).filter((r) => !pins.includes(r.id)).slice(0, limit)
      return { pinned, recents }
    }
    shape.sidebarChats = sidebarChats
    shape.togglePin = togglePinList

    /** The rail (the frame's `sidebar` seat): places and conversations, and the person at the foot. */
    function Rail({ collapsed, drawer, useCampaign, useTheme, useMotion, useSkin, usePanelInfo, useSessions, useSessionStatus, useWorkspaces, renderSlot, select, toggle, openChat, openHome, newHome }) {
      const data = useCampaign((s) => s)
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      const motionPref = useMotion ? useMotion((m) => m) : 'Full'
      const skin = useSkin ? useSkin((k) => k) : 'hax'
      const { motion } = motionLib()
      const list = useSessions ? useSessions((s) => s) : null
      const statuses = useSessionStatus ? useSessionStatus((s) => s) : null
      const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null
      const active = usePanelInfo ? usePanelInfo((info) => info.activePanelId) : null
      const [pins, setPins] = React.useState(loadPins)
      const [menu, setMenu] = React.useState(false)
      const rows = chatRows({ list, workspaces, statuses, workspace: config().workspace })
      const { pinned, recents } = sidebarChats(rows, pins)
      const open = openCount(data.today)
      const running = rows.some((r) => r.state === 'running' || r.state === 'waiting')
      const mark = open > 0 ? 'needs' : running ? 'working' : 'idle'
      const me = String(data?.brief?.person?.full_name ?? '').trim().split(/\s+/)[0] || 'You'
      const at = (key) => active === key
      const go = (key) => { select(key); if (drawer) toggle() }
      const talk = () => { openHome(); select(null); if (drawer) toggle() }
      const ask = () => { newHome(); select(null); if (drawer) toggle() }
      const person = () => go(KEY('you'))
      const pin = (id) => { const next = togglePinList(pins, id); setPins(next); savePins(next) }
      const stateDot = (r) => r.state === 'running' || r.state === 'waiting' ? h('span', { className: 'hx-side-state', 'aria-hidden': 'true' }) : null
      const chatRow = (r) => h('div', { className: `hx-side-chat${r.current ? ' is-current' : ''}${r.state === 'running' || r.state === 'waiting' ? ' is-live' : ''}`, key: r.id },
        h('button', { type: 'button', className: 'hx-side-chat-main', onClick: () => { openChat(r.id); select(null); if (drawer) toggle() } },
          stateDot(r), h('span', { className: 'ellipsis' }, r.title)),
        h('button', { type: 'button', className: 'hx-side-pin', title: pins.includes(r.id) ? 'Unpin' : 'Pin', 'aria-label': pins.includes(r.id) ? `Unpin ${r.title}` : `Pin ${r.title}`, 'aria-pressed': pins.includes(r.id), onClick: () => pin(r.id) }, 'Pin'))
      const wordmark = h('span', { className: 'hx-side-word' }, 'Hax', h('b', null, 'Jobs'))
      const brand = h('div', { className: 'hx-side-brand' },
        h(HaxMark, { size: 24, state: mark }),
        wordmark,
        h('button', { type: 'button', className: 'hx-side-fold', 'aria-label': 'Hide the sidebar', title: 'Hide the sidebar', onClick: toggle }, '‹'))

      if (collapsed && !drawer) {
        return h(MotionRoot, { pref: motionPref },
          h('nav', { className: 'hx-theme hx-side is-rail', 'data-theme': theme, 'data-skin': skin, 'aria-label': 'Places' },
            h(HxStyleTag),
            h(motion.button, { type: 'button', className: 'hx-side-rail-brand', 'aria-label': 'Show the sidebar', onClick: toggle, initial: { opacity: 0, y: MOTION.rise }, animate: { opacity: 1, y: 0 }, transition: MOTION.enter }, h(HaxMark, { size: 24, state: mark })),
            h('button', { type: 'button', className: 'hx-side-rail-btn', title: 'Ask Hax', 'aria-label': 'Ask Hax', onClick: ask }, h(Icon, { name: 'plus' })),
            h('button', { type: 'button', className: 'hx-side-rail-btn', title: 'Today', 'aria-label': `Today${open ? `, ${open} need you` : ''}`, onClick: talk }, h(Icon, { name: 'today' }), open ? h('span', { className: 'hx-side-badge' }, String(open)) : null),
            h('button', { type: 'button', className: 'hx-side-rail-btn', title: 'Roles', 'aria-label': 'Roles', onClick: () => go(KEY('roles')) }, h(Icon, { name: 'doc' })),
            h('button', { type: 'button', className: 'hx-side-rail-btn', title: 'People', 'aria-label': 'People', onClick: () => go(KEY('people')) }, h(Icon, { name: 'you' })),
            h('button', { type: 'button', className: 'hx-side-rail-btn hx-side-rail-me', title: 'You', 'aria-label': 'You', onClick: person }, h('span', { className: 'hx-side-avatar' }, me.slice(0, 1).toUpperCase()))))
      }

      return h(MotionRoot, { pref: motionPref },
        h('nav', { className: 'hx-theme hx-side', 'data-theme': theme, 'data-skin': skin, 'aria-label': 'Places and conversations' },
          h(HxStyleTag),
          h(motion.div, { initial: { opacity: 0, y: MOTION.rise }, animate: { opacity: 1, y: 0 }, transition: MOTION.enter }, brand),
          h('div', { className: 'hx-side-places' },
            h('button', { type: 'button', className: 'hx-side-item hx-side-ask', onClick: ask }, h(Icon, { name: 'plus' }), h('span', null, 'Ask Hax')),
            h('button', { type: 'button', className: `hx-side-item${at(null) ? ' is-on' : ''}`, 'aria-current': at(null) ? 'page' : undefined, onClick: talk },
              h(Icon, { name: 'today' }), h('span', null, 'Today'), open ? h('span', { className: 'hx-side-badge', 'aria-label': `${open} need you` }, String(open)) : null),
            h('button', { type: 'button', className: `hx-side-item${at(KEY('roles')) ? ' is-on' : ''}`, 'aria-current': at(KEY('roles')) ? 'page' : undefined, onClick: () => go(KEY('roles')) }, h(Icon, { name: 'doc' }), h('span', null, 'Roles')),
            h('button', { type: 'button', className: `hx-side-item${at(KEY('people')) ? ' is-on' : ''}`, 'aria-current': at(KEY('people')) ? 'page' : undefined, onClick: () => go(KEY('people')) }, h(Icon, { name: 'you' }), h('span', null, 'People'))),
          h('div', { className: 'hx-side-scroll' },
            pinned.length ? h('div', { key: 'pinned', className: 'hx-side-group' },
              h('div', { className: 'hx-side-label' }, 'Pinned'),
              pinned.map(chatRow)) : null,
            h('div', { key: 'recents', className: 'hx-side-group' },
              h('div', { className: 'hx-side-label' }, 'Recents'),
              recents.length ? recents.map(chatRow) : h('p', { className: 'hx-side-empty' }, 'No conversations yet.'))),
          h('div', { className: 'hx-side-foot' },
            menu ? h('div', { className: 'hx-side-menu', role: 'menu' },
              h('button', { type: 'button', role: 'menuitem', onClick: () => { setMenu(false); person() } }, 'You'),
              h('button', { type: 'button', role: 'menuitem', onClick: () => { setMenu(false); go(KEY('you')) } }, 'Appearance'),
              h('button', { type: 'button', role: 'menuitem', onClick: () => { setTheme(theme === 'dark' ? 'light' : 'dark'); setMenu(false) } }, theme === 'dark' ? 'Light' : 'Dark'),
              h('button', { type: 'button', role: 'menuitem', onClick: () => { setMotion(motionPref === 'Full' ? 'Off' : 'Full'); setMenu(false) } }, motionPref === 'Full' ? 'Motion: full' : 'Motion: off'),
              renderSlot ? h('div', { className: 'hx-side-menu-settings' }, renderSlot('sidebar.settings', {})) : null) : null,
            h('button', { type: 'button', className: 'hx-side-me', 'aria-expanded': menu, onClick: () => setMenu(!menu) },
              h('span', { className: 'hx-side-avatar' }, me.slice(0, 1).toUpperCase()),
              h('span', { className: 'grow' }, me),
              h('span', { className: 'hx-side-me-more', 'aria-hidden': 'true' }, '⋯')))))
    }
    // Plan 029 C2: Roles, one page whose tabs are the lines of work with open roles, then Saved and Bin. A role's line
    // is its profile, from `from_tracks` on the person's own profiles, never a guess from its title.

    /** The profile a scored role was routed to, by the track the timeline recorded on its scored line. */
    function profileOfTrack(profiles, track) {
      if (!track) return null
      for (const p of Array.isArray(profiles) ? profiles : []) if ((p.from_tracks ?? []).includes(track)) return p
      return null
    }
    /** The lines of work that have open roles: APPLY or MAYBE, not submitted, grouped by profile, most first. */
    function roleLines(rolesIndex, profiles) {
      const lines = new Map()
      for (const r of Object.values(rolesIndex?.roles ?? {})) {
        if (r?.verdict !== 'APPLY' && r?.verdict !== 'MAYBE') continue
        if (r.submitted) continue
        const p = profileOfTrack(profiles, r.track)
        if (!p) continue
        if (!lines.has(p.id)) lines.set(p.id, { id: p.id, name: p.name, roles: [] })
        lines.get(p.id).roles.push(r)
      }
      return [...lines.values()]
        .map((l) => ({ ...l, roles: l.roles.slice().sort((a, b) => String(b.first_seen_at ?? '').localeCompare(String(a.first_seen_at ?? ''))) }))
        .sort((a, b) => b.roles.length - a.roles.length)
    }
    /** The bin: the roles put aside (holds), with their company and title from the scored line when there is one. */
    function holdRows(holds, rolesIndex) {
      const index = rolesIndex?.roles ?? {}
      return (Array.isArray(holds) ? holds : Array.isArray(holds?.holds) ? holds.holds : [])
        .map((h) => {
          const r = index[h.id] ?? {}
          return { app_id: h.id, id: h.id, company: r.company ?? roleTitle(h.id), role: r.role ?? '', since: h.since, reason: h.reason ?? '', url: r.url ?? null }
        })
        .sort((a, b) => String(b.since ?? '').localeCompare(String(a.since ?? '')))
    }
    /** The saved list, whatever shape the read gives (an array or {saves}). */
    function savedList(saves) { return Array.isArray(saves) ? saves : Array.isArray(saves?.saves) ? saves.saves : [] }
    /** A role row's date, as the person reads dates. */
    function roleDate(r) {
      const d = r?.first_seen_at ?? r?.since
      if (!d) return ''
      const at = new Date(d)
      return Number.isNaN(at.getTime()) ? '' : at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    }
    shape.roleLines = roleLines
    shape.holdRows = holdRows
    shape.savedList = savedList
    shape.profileOfTrack = profileOfTrack

    function RoleRow({ r, onClick, children }) {
      return h('div', { className: 'hx-role-row' },
        h('button', { type: 'button', className: 'hx-role-main', onClick },
          h('span', { className: 'hx-role-tile', 'aria-hidden': 'true' }, String(r.company ?? r.role ?? '?').slice(0, 1).toUpperCase()),
          h('span', { className: 'hx-role-text' }, h('b', null, r.company ?? r.id), r.role ? h('span', null, r.role) : null)),
        h('span', { className: 'hx-role-date' }, roleDate(r)),
        children)
    }

    function RolesPage({ useCampaign, select }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const lines = roleLines(data?.roles, data?.profiles)
      const saved = savedList(data?.saves)
      const bin = holdRows(data?.holds, data?.roles)
      const [tab, setTab] = React.useState(null)
      const [dossier, setDossier] = React.useState(null)
      const [done, setDone] = React.useState(null)
      const [busy, setBusy] = React.useState(null)
      const current = tab ?? lines[0]?.id ?? (saved.length ? 'saved' : bin.length ? 'bin' : null)
      const line = lines.find((l) => l.id === current) ?? null
      const bringBack = async (r) => {
        setBusy(r.app_id)
        try {
          const out = await callOp({ op: 'bring_back', app_id: r.app_id })
          setDone({ id: r.app_id, said: out.said ?? 'Brought it back', undo: out.undo ?? 'not_for_me' })
          refresh()
        } catch (e) { setDone({ id: r.app_id, error: String(e?.message ?? e) }) } finally { setBusy(null) }
      }
      const undo = async () => {
        if (!done?.undo) return
        setBusy(done.id)
        try { await callOp({ op: done.undo, app_id: done.id }); setDone(null); refresh() } catch (e) { setDone({ ...done, error: String(e?.message ?? e) }) } finally { setBusy(null) }
      }
      const applyNow = (r) => { startTask(`Apply to ${r.company ?? r.id}${r.role ? `, ${r.role}` : ''} (${r.id ?? r.app_id}). Draft it and show me before anything is sent.`); select(null) }
      const rows = current === 'saved' ? saved.map((s) => ({ ...s, app_id: s.id })) : current === 'bin' ? bin : line?.roles ?? []
      const tabs = [
        ...lines.map((l) => ({ id: l.id, label: l.name, n: l.roles.length })),
        { id: 'saved', label: 'Saved', n: saved.length },
        { id: 'bin', label: 'Bin', n: bin.length },
      ]
      return h('div', { className: 'hx-theme hx-page', 'data-page': 'roles' },
        h(HxStyleTag),
        h('div', { className: 'hx-head' },
          h('h1', { className: 'hx-title' }, 'Roles'),
          h('p', { className: 'hx-sub' }, `${lines.reduce((n, l) => n + l.roles.length, 0)} open roles, by the kind of work.`)),
        h('div', { className: 'hx-tabs', role: 'tablist' }, tabs.map((t) => h('button', {
          key: t.id, type: 'button', role: 'tab', className: `hx-tab${current === t.id ? ' on' : ''}`, 'aria-selected': current === t.id,
          onClick: () => setTab(t.id),
        }, t.label, t.n ? h('span', { className: 'hx-tab-n' }, String(t.n)) : null))),
        done ? h('div', { className: 'hx-role-receipt', role: 'status' },
          h('span', null, done.error ?? done.said),
          !done.error ? h('button', { type: 'button', className: 'hx-link', onClick: undo, disabled: Boolean(busy) }, 'Undo') : null) : null,
        rows.length
          ? h('div', { className: 'hx-roles' }, rows.map((r) => h(RoleRow, {
            key: r.app_id ?? r.id, r,
            onClick: () => (current === 'saved' ? applyNow(r) : current === 'bin' ? null : setDossier({ id: r.app_id, title: roleName(r.app_id, data?.roles?.roles) })),
          },
            current === 'saved' ? h('button', { type: 'button', className: 'hx-btn hx-primary hx-role-act', onClick: () => applyNow(r) }, 'Apply now') : null,
            current === 'bin' ? h('button', { type: 'button', className: 'hx-btn hx-role-act', disabled: busy === r.app_id, onClick: () => bringBack(r) }, busy === r.app_id ? 'Bringing back…' : 'Bring back') : null)))
          : h('p', { className: 'hx-empty' }, current === 'saved' ? 'Nothing saved.' : current === 'bin' ? 'The bin is empty.' : 'No open roles in this line yet.'),
        dossier ? h(DossierSheet, { id: dossier.id, title: dossier.title, onClose: () => setDossier(null) }) : null)
    }
    // Plan 029 C2: People, grouped by company. A company opens its thread with Hax.

    /** The contacts grouped by company, the fullest group first, each person's name and what they do. */
    function peopleGroups(people) {
      const list = Array.isArray(people?.contacts) ? people.contacts : []
      const groups = new Map()
      for (const p of list) {
        const company = String(p?.company ?? '').trim() || 'No company yet'
        if (!groups.has(company)) groups.set(company, { company, people: [] })
        groups.get(company).people.push({ id: p.id, name: p.name ?? '', role: p.role ?? '', kind: p.kind ?? '', url: p.profile_url ?? null })
      }
      return [...groups.values()].sort((a, b) => b.people.length - a.people.length || a.company.localeCompare(b.company))
    }
    shape.peopleGroups = peopleGroups

    function PeoplePage({ useCampaign, select }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const groups = peopleGroups(data?.people)
      const ask = (g) => {
        startTask(`Who do I know at ${g.company}, and what should I do about them? ${g.people.map((p) => `${p.name} (${p.role})`).join('; ')}`)
        select(null)
      }
      return h('div', { className: 'hx-theme hx-page', 'data-page': 'people' },
        h(HxStyleTag),
        h('div', { className: 'hx-head' },
          h('h1', { className: 'hx-title' }, 'People'),
          h('p', { className: 'hx-sub' }, groups.length ? `${groups.length} ${groups.length === 1 ? 'company' : 'companies'} with people worth knowing.` : 'No one yet.')),
        groups.length
          ? h('div', { className: 'hx-people' }, groups.map((g) => h('button', { key: g.company, type: 'button', className: 'hx-person-group', onClick: () => ask(g) },
            h('span', { className: 'hx-role-tile', 'aria-hidden': 'true' }, g.company.slice(0, 1).toUpperCase()),
            h('span', { className: 'hx-role-text' }, h('b', null, g.company), h('span', null, g.people.map((p) => p.name).filter(Boolean).join(', ') || 'No names yet')),
            h('span', { className: 'hx-role-date' }, `${g.people.length}`))))
          : h('p', { className: 'hx-empty' }, 'People Hax finds for the companies you applied to will be here.'))
    }

    // Plan 016 S2: setup and onboarding with Hax. One card in the middle of the window, Hax's mark above it, the next
    // card sliding in from the right and Back sliding it out. The progress line runs across the top.
    //
    // The questions, the seven paths, the lines of work and every piece of copy come from hj/lib/onboard-paths.json
    // through GET /haxjobs/read?q=onboarding (hj onboard view --json), so this file holds no question text of its own.
    // Each answer is one instant op on POST /haxjobs/op, the same op Hax calls, and then the view is re-read, so a
    // reload lands on the same card. Nothing here applies for anything.
    const ONBOARD_CSS = `
.ob-flow{position:relative;display:flex;flex-direction:column;height:100%;min-height:0;background:var(--ground);color:var(--ink);overflow:hidden}
.ob-flow .ob-bar{height:3px;background:var(--line);flex:none}
.ob-flow .ob-bar span{display:block;height:100%;background:var(--brass)}
.ob-flow .ob-top{display:flex;align-items:center;gap:4px;padding:10px 16px 0;flex:none}
.ob-flow .ob-icon{width:34px;height:34px;border:0;background:none;color:var(--muted);font-size:19px;line-height:1;border-radius:8px;display:grid;place-items:center}
.ob-flow .ob-icon:hover{background:var(--raised);color:var(--ink)}
.ob-flow .ob-spacer{width:34px;flex:none}
.ob-flow .ob-skip{margin-left:auto;border:0;background:none;color:var(--faint);font-size:13.5px;padding:7px 4px}
.ob-flow .ob-skip:hover{color:var(--ink)}
.ob-flow .ob-stage{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;align-items:center;padding:0 20px 56px}
.ob-flow .ob-mark{margin:6px 0 16px;flex:none}
.ob-flow .ob-card{width:100%;max-width:560px;display:flex;flex-direction:column;gap:14px}
.ob-flow .ob-card h1{font-family:var(--serif);font-size:29px;font-weight:600;letter-spacing:-.015em;line-height:1.22;margin:0}
.ob-flow .ob-lead{color:var(--muted);font-size:16px;margin:0;line-height:1.5}
.ob-flow .ob-why{color:var(--faint);font-size:14px;margin:-4px 0 0}
.ob-flow .ob-kicker{color:var(--brass);font-size:13px;margin:0}
.ob-flow .ob-q{margin:4px 0 -4px;font-size:15px}
.ob-flow .ob-cards{display:flex;flex-direction:column;gap:8px}
.ob-flow .ob-pick{display:flex;flex-direction:column;gap:2px;text-align:left;border:1px solid var(--line);background:var(--raised);border-radius:14px;padding:14px 16px;color:var(--ink);font-size:15.5px;transition:border-color .15s}
.ob-flow .ob-pick small{color:var(--faint);font-size:13px}
.ob-flow .ob-pick:hover{border-color:var(--faint)}
.ob-flow .ob-pick.on{border-color:var(--brass);box-shadow:0 0 0 1px var(--brass)}
.ob-flow .ob-chips{display:flex;gap:8px;flex-wrap:wrap}
.ob-flow .ob-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--raised);border-radius:999px;padding:9px 16px;font-size:14.5px;color:var(--muted);min-height:40px}
.ob-flow .ob-chip:hover{border-color:var(--faint);color:var(--ink)}
.ob-flow .ob-chip.on{background:var(--brass);border-color:var(--brass);color:var(--on-brass);font-weight:600}
.ob-flow .ob-chip.ghost{border-style:dashed;color:var(--faint);background:none}
.ob-flow .ob-input{width:100%;border:1px solid var(--line);background:var(--raised);color:var(--ink);border-radius:12px;padding:13px 16px;font:inherit;font-size:16px;outline:none;transition:border-color .15s}
.ob-flow .ob-input:focus{border-color:var(--brass)}
.ob-flow .ob-input::placeholder{color:var(--faint)}
.ob-flow .ob-next{border:0;background:var(--ink);color:var(--ground);border-radius:12px;padding:12px 22px;font-size:15px;font-weight:600;min-height:44px;align-self:flex-start;margin-top:4px}
.ob-flow .ob-next[disabled]{background:var(--line);color:var(--faint);cursor:default}
.ob-flow .ob-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.ob-flow .ob-link{border:0;background:none;padding:0;color:var(--muted);font-size:14px;text-decoration:underline;text-underline-offset:3px;text-decoration-color:var(--line-2);min-height:32px;align-self:flex-start}
.ob-flow .ob-link:hover{color:var(--ink);text-decoration-color:var(--brass)}
.ob-flow .ob-rows{display:flex;flex-direction:column}
.ob-flow .ob-row{display:flex;align-items:center;gap:12px;padding:13px 0;border-bottom:1px solid var(--line);font-size:15px}
.ob-flow .ob-row .grow{flex:1;min-width:0}
.ob-flow .ob-row .tick{color:var(--brass);flex:none}
.ob-flow .ob-row .note{color:var(--faint)}
.ob-flow .ob-read{display:flex;align-items:center;gap:8px;color:var(--muted);margin:0}
.ob-flow .ob-read .tick{color:var(--brass)}
.ob-flow .ob-error{margin:0;color:var(--due);font-size:14px;border:1px solid var(--due);border-radius:10px;padding:10px 12px}
.ob-flow .ob-files{display:flex;flex-direction:column;gap:6px;font-size:14px;color:var(--muted)}
.ob-flow .ob-upload{position:relative;display:inline-flex;align-items:center;justify-content:center;border:1px dashed var(--line-2);border-radius:12px;padding:11px 16px;color:var(--ink);cursor:pointer;min-height:44px}
.ob-flow .ob-upload input{position:absolute;inset:0;opacity:0;cursor:pointer}
.ob-flow .ob-upload:hover{border-color:var(--faint)}

.ob-flow .ob-deck{position:relative;height:296px;margin:4px 0 0}
.ob-flow .ob-dk-slot{position:absolute;inset:0 0 auto 0}
.ob-flow .ob-dk{position:relative;min-height:230px;background:var(--raised);border:1px solid var(--line);border-radius:20px;padding:20px 20px 16px;box-shadow:0 1px 2px rgba(0,0,0,.2),0 14px 30px rgba(0,0,0,.22);cursor:grab;touch-action:pan-y;user-select:none;display:flex;flex-direction:column;gap:3px}
.ob-flow .ob-dk:active{cursor:grabbing}
.ob-flow .ob-dk-line{color:var(--brass);font-size:12.5px}
.ob-flow .ob-dk-co{font-family:var(--serif);font-size:22px;font-weight:600;letter-spacing:-.01em;line-height:1.25}
.ob-flow .ob-dk-role{color:var(--muted);font-size:15px}
.ob-flow .ob-dk-facts{display:flex;gap:14px;flex-wrap:wrap;color:var(--faint);font-size:12.5px;margin-top:8px}
.ob-flow .ob-dk-btns{margin-top:auto;padding-top:16px;display:flex;gap:8px;justify-content:flex-end;align-items:center}
.ob-flow .ob-dk-go{padding:9px 18px;min-height:40px;font-size:14px;margin:0}
.ob-flow .ob-tag{position:absolute;top:14px;padding:4px 10px;border-radius:8px;font-size:13px;font-weight:700;letter-spacing:.02em;pointer-events:none}
.ob-flow .ob-tag.yes{right:14px;color:var(--brass);border:2px solid var(--brass)}
.ob-flow .ob-tag.no{left:14px;color:var(--faint);border:2px solid var(--faint)}
.ob-flow .ob-tag.never{left:50%;transform:translateX(-50%);color:var(--faint);border:2px dashed var(--faint)}
.ob-flow .ob-receipt{margin:6px 0 0;color:var(--muted);font-size:14px;text-align:center;min-height:20px}
.ob-flow .ob-searching{display:flex;flex-direction:column;gap:8px;color:var(--muted);font-size:15px}
.ob-flow .ob-searching b{color:var(--ink);font-weight:500}
@media (max-width:520px){.ob-flow .ob-card h1{font-size:25px}.ob-flow .ob-stage{padding:0 14px 40px}}
`

    /** The cards of the flow for this person, from the pack's answers and the one table. */
    function onboardingScreens(view) {
      const flow = view && view.flow
      if (!flow || !Array.isArray(flow.paths)) return []
      const chosen = flow.paths.find((p) => p.id === view.path) || null
      const copy = flow.copy || {}
      const out = [
        { id: 'hello', kind: 'hello', copy: copy.hello || {} },
        { id: 'path', kind: 'path', copy: copy.path || {} },
        { id: 'name', kind: 'name', copy: copy.name || {} },
        { id: 'where', kind: 'where', copy: copy.where || {} },
        { id: 'rtw', kind: 'rtw', copy: copy.rtw || {} },
      ]
      for (const q of chosen && chosen.questions ? chosen.questions : []) {
        if (q.when && !(q.when.equals || []).includes(view.answers ? view.answers[q.when.key] : undefined)) continue
        out.push({ id: q.key, kind: 'ask', q, copy: {}, path: chosen })
      }
      for (const id of ['done', 'want', 'when', 'doors', 'understood', 'may', 'deck']) out.push({ id, kind: id, copy: copy[id] || {} })
      return out
    }

    /** Where the person is: the card the pack says is next, else the first one. */
    function onboardingAt(view) {
      const screens = onboardingScreens(view)
      if (!screens.length) return 0
      const at = view && view.next ? screens.findIndex((s) => s.id === view.next) : -1
      return at >= 0 ? at : 0
    }

    /** The question with this key, from the table (a shared one or the chosen path's). */
    function onboardingQuestion(view, key) {
      const flow = (view && view.flow) || {}
      const all = [...(flow.questions || []), ...((flow.paths || []).flatMap((p) => p.questions || []))]
      return all.find((q) => q.key === key) || null
    }

    /** A question's option as the person reads it. */
    function onboardingOption(view, key, value) {
      const q = onboardingQuestion(view, key)
      const list = key === 'doors' ? ((view.flow || {}).doors || []) : (q && q.options) || []
      const o = list.find((x) => (typeof x === 'string' ? x : x.id) === value)
      return o ? (typeof o === 'string' ? o : o.name) : value
    }

    /** The sentences of "Here is what I understood", each with the card an Edit goes back to. */
    function onboardingSummary(view) {
      const a = (view && view.answers) || {}
      const flow = (view && view.flow) || {}
      const chosen = (flow.paths || []).find((p) => p.id === view.path)
      const rows = []
      if (chosen) rows.push({ id: 'path', text: chosen.title })
      if (a.place) rows.push({ id: 'where', text: 'In ' + a.place + (a.travel ? ', ' + String(onboardingOption(view, 'travel', a.travel)).toLowerCase() + ' away' : '') })
      if (a.rtw) rows.push({ id: 'rtw', text: onboardingOption(view, 'rtw', a.rtw) })
      if (a.want && a.want.length) {
        const names = a.want.map((id) => ((flow.lines || []).find((l) => l.id === id) || {}).name || id)
        rows.push({ id: 'want', text: 'Looking for ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ' and ' + (names.length - 3) + ' more' : '') })
      }
      if (a.when) rows.push({ id: 'when', text: String(onboardingOption(view, 'when', a.when)) + (a.start ? ', starting ' + String(onboardingOption(view, 'start', a.start)).toLowerCase() : '') })
      if (a.doors && a.doors.length) rows.push({ id: 'doors', text: 'Doors open: ' + a.doors.map((id) => onboardingOption(view, 'doors', id)).join(', ') })
      // Plan 016 S4: the summary is built from the drafted model as well as the answers.
      const items = ((view && view.model && view.model.items) || []).filter((x) => /^(experience|education|project|achievement|skill)\//.test(x.id))
      if (items.length) {
        const jobs = items.filter((x) => x.id.startsWith('experience/')).length
        const study = items.filter((x) => x.id.startsWith('education/')).length
        const rest = items.length - jobs - study
        const parts = []
        if (jobs) parts.push(jobs + (jobs === 1 ? ' job' : ' jobs'))
        if (study) parts.push(study === 1 ? 'your course' : study + ' courses')
        if (rest) parts.push(rest + ' more things')
        rows.push({ id: 'done', text: 'From your CV I read ' + parts.join(', ') })
      }
      return rows
    }
    shape.onboardingScreens = onboardingScreens
    shape.onboardingAt = onboardingAt
    shape.onboardingSummary = onboardingSummary
    shape.onboardingQuestion = onboardingQuestion



    // Plan 016 S5: the first three roles as a deck. Right: Hax gets it ready, nothing is sent. Left: saved for later.
    // Down: never this kind, kept as a preference. The answer is also kept in this browser, so a remount does not bring
    // a card back before the timeline read catches up.
    const FIRST_KEY = 'haxjobs.setup.first.v1'
    function firstChoices() {
      try { return JSON.parse(globalThis.localStorage?.getItem(FIRST_KEY) ?? '{}') || {} } catch { return {} }
    }
    function keepFirstChoice(appId, how) {
      try { const all = firstChoices(); all[appId] = { how, at: new Date().toISOString() }; globalThis.localStorage?.setItem(FIRST_KEY, JSON.stringify(all)) } catch {}
    }
    shape.firstChoices = firstChoices

    /** One role card: drag it right, left or down, or use the buttons or the arrow keys. */
    function RoleCard({ role, depth, top, onAnswer }) {
      const { motion, useMotionValue, useTransform, animate } = motionLib()
      const x = useMotionValue(0)
      const y = useMotionValue(0)
      const rotate = useTransform(x, [-220, 220], [-8, 8])
      const yes = useTransform(x, [30, 120], [0, 1])
      const no = useTransform(x, [-120, -30], [1, 0])
      const never = useTransform(y, [30, 120], [0, 1])
      const [out, setOut] = React.useState(null)
      const fired = React.useRef(false)
      const fly = (how) => {
        if (fired.current) return
        fired.current = true
        setOut(how)
        const to = how === 'right' ? { x: 520 } : how === 'left' ? { x: -520 } : { y: 420 }
        if (to.x) animate(x, to.x, { duration: 0.26, ease: MOTION.ease })
        else animate(y, to.y, { duration: 0.26, ease: MOTION.ease })
        setTimeout(() => onAnswer(how), 200)
      }
      React.useEffect(() => {
        if (!top || out) return
        const k = (e) => { if (e.key === 'ArrowRight') fly('right'); if (e.key === 'ArrowLeft') fly('left'); if (e.key === 'ArrowDown') fly('down') }
        window.addEventListener('keydown', k)
        return () => window.removeEventListener('keydown', k)
      })
      return h(motion.div, {
        className: 'ob-dk-slot',
        style: { zIndex: 10 - depth, pointerEvents: out ? 'none' : 'auto' },
        initial: { scale: 0.94, opacity: 0, y: 16 },
        animate: { scale: 1 - depth * 0.04, opacity: 1 - depth * 0.18, y: depth * 10 },
        transition: MOTION.springSoft,
      },
        h(motion.div, {
          className: 'ob-dk', style: { x, y, rotate },
          drag: top && !out ? true : false, dragSnapToOrigin: !out, dragElastic: 0.6,
          onDragEnd: (e, info) => {
            if (info.offset.x > 110 || info.velocity.x > 600) fly('right')
            else if (info.offset.x < -110 || info.velocity.x < -600) fly('left')
            else if (info.offset.y > 110 || info.velocity.y > 600) fly('down')
          },
        },
          h(motion.span, { className: 'ob-tag yes', style: { opacity: yes } }, 'Go ahead'),
          h(motion.span, { className: 'ob-tag no', style: { opacity: no } }, 'Not now'),
          h(motion.span, { className: 'ob-tag never', style: { opacity: never } }, 'Never this kind'),
          h('span', { className: 'ob-dk-line' }, role.line && role.line.name ? role.line.name : 'A role Hax checked'),
          h('span', { className: 'ob-dk-co' }, role.company || role.app_id),
          h('span', { className: 'ob-dk-role' }, role.role || ''),
          h('div', { className: 'ob-dk-facts' },
            h('span', null, (role.verdict || 'checked') + (role.score !== null && role.score !== undefined ? ', ' + role.score : '')),
            h('span', null, 'Right to work and place pass')),
          top ? h('div', { className: 'ob-dk-btns' },
            h('button', { type: 'button', className: 'ob-link', onClick: () => fly('left') }, 'Not now'),
            h('button', { type: 'button', className: 'ob-link', onClick: () => fly('down') }, 'Never'),
            h('button', { type: 'button', className: 'ob-next ob-dk-go', onClick: () => fly('right') }, 'Go ahead')) : null))
    }

    /** The deck card of the flow: the three roles, a receipt for the last answer, and the end. */
    function FirstThree({ view, copy, onDeckAnswer, onFinish, busy, finding, onFind }) {
      const { motion, AnimatePresence } = motionLib()
      const [gone, setGone] = React.useState([])
      const [receipt, setReceipt] = React.useState(null)
      const choices = firstChoices()
      const roles = (view.first && view.first.roles) || []
      const left = roles.filter((r) => !gone.includes(r.app_id) && !choices[r.app_id])
      const answer = (role, how) => {
        keepFirstChoice(role.app_id, how)
        setReceipt({ right: "I'll get it ready. Nothing is sent without you.", left: 'Saved for later.', down: "Got it. I won't show you that kind again." }[how])
        setGone((g) => [...g, role.app_id])
        onDeckAnswer(role, how)
      }
      if (!roles.length) {
        return h(React.Fragment, null,
          h('h1', null, finding ? 'Finding your first three.' : (copy.done || "That's me set up.")),
          finding
            ? h('div', { className: 'ob-searching' },
              h('p', null, 'Searching near ' + ((view.answers && view.answers.place) || 'you') + '.'),
              h('p', null, 'Checking each one can take you on.'),
              h('p', null, h('b', null, 'Picking the best fits.')))
            : h('p', { className: 'ob-lead' }, copy.done_lead),
          !finding && onFind ? h('button', { type: 'button', className: 'ob-next', disabled: busy, onClick: onFind }, 'Find my first three') : null,
          !finding ? h('button', { type: 'button', className: 'ob-link', onClick: onFinish, disabled: busy }, 'Go to Today') : null)
      }
      if (!left.length) {
        return h(React.Fragment, null,
          h('h1', null, copy.done || "That's me set up."),
          h('p', { className: 'ob-lead' }, copy.done_lead),
          h('p', { className: 'ob-receipt', role: 'status' }, receipt || ''),
          h('button', { type: 'button', className: 'ob-next', disabled: busy, onClick: onFinish }, 'Go to Today'))
      }
      return h(React.Fragment, null,
        h('h1', null, roles.length > 1 ? 'Your first three.' : 'One more to look at.'),
        h('p', { className: 'ob-lead' }, copy.lead),
        h('div', { className: 'ob-deck' },
          h(AnimatePresence, null, left.slice(0, 3).reverse().map((r, i, arr) => {
            const depth = arr.length - 1 - i
            return h(RoleCard, { key: r.app_id, role: r, depth, top: depth === 0, onAnswer: (how) => answer(r, how) })
          }))),
        h('p', { className: 'ob-receipt', role: 'status' }, receipt || ''))
    }

    /** One card's body, drawn from the table's copy and the person's answers. */
    function OnboardingCard({ view, screen, busy, reading, readState, fileError, onSave, onSaveMany, onJump, onPickFile, onDeckAnswer, onFinish, finding, onFind }) {
      const copy = screen.copy || {}
      const a = view.answers || {}
      const flow = view.flow || {}
      const q = (key) => onboardingQuestion(view, key) || {}
      const [text, setText] = React.useState({})
      const [open, setOpen] = React.useState(null)
      const value = (key) => (text[key] !== undefined ? text[key] : a[key] !== undefined ? a[key] : '')
      const set = (key, v) => setText((t) => ({ ...t, [key]: v }))
      const opt = (key) => (q(key).options || [])
      if (screen.kind === 'hello') {
        return h(React.Fragment, null,
          h('h1', null, copy.title || "Hi, I'm Hax."),
          h('p', { className: 'ob-lead' }, copy.lead),
          h('button', { type: 'button', className: 'ob-next', onClick: () => onJump(1) }, copy.cta || "Let's start"),
          h('button', { type: 'button', className: 'ob-link', onClick: () => onJump(onboardingScreens(view).findIndex((s) => s.id === 'done')) }, copy.cv_link || 'I have a CV'))
      }
      if (screen.kind === 'path') {
        return h(React.Fragment, null,
          h('h1', null, copy.title),
          h('div', { className: 'ob-cards' }, (flow.paths || []).map((p) => h('button', {
            key: p.id, type: 'button', className: 'ob-pick' + (view.path === p.id ? ' on' : ''), disabled: busy,
            onClick: () => onSave('path', p.id),
          }, h('span', null, p.title), p.note ? h('small', null, p.note) : null))))
      }
      if (screen.kind === 'name') {
        return h(React.Fragment, null,
          h('h1', null, copy.title || q('name').question),
          h('input', { className: 'ob-input', placeholder: q('name').placeholder || 'First name', value: value('name'), autoFocus: true, onChange: (e) => set('name', e.target.value), onKeyDown: (e) => { if (e.key === 'Enter' && String(value('name')).trim()) onSaveMany([['name', value('name')], ['email', value('email')]]) } }),
          h('input', { className: 'ob-input', placeholder: q('email').placeholder || 'Email', value: value('email'), onChange: (e) => set('email', e.target.value), onKeyDown: (e) => { if (e.key === 'Enter' && String(value('name')).trim()) onSaveMany([['name', value('name')], ['email', value('email')]]) } }),
          copy.email_note ? h('p', { className: 'ob-why' }, copy.email_note) : null,
          h('button', { type: 'button', className: 'ob-next', disabled: busy || !String(value('name')).trim(), onClick: () => onSaveMany([['name', value('name')], ['email', value('email')]]) }, 'Next'))
      }
      if (screen.kind === 'where') {
        const place = value('place')
        return h(React.Fragment, null,
          h('h1', null, (copy.title || 'Where are you') + (a.name ? ', ' + String(a.name).split(' ')[0] : '') + '?'),
          h('input', { className: 'ob-input', placeholder: q('place').placeholder || 'Town or postcode area', value: place, autoFocus: true, onChange: (e) => set('place', e.target.value), onKeyDown: (e) => { if (e.key === 'Enter' && String(place).trim()) onSaveMany([['place', place], ['travel', value('travel')]]) } }),
          h('p', { className: 'ob-q' }, copy.travel || q('travel').question),
          h('div', { className: 'ob-chips' }, opt('travel').map((o) => h('button', {
            key: o.id, type: 'button', className: 'ob-chip' + (value('travel') === o.id ? ' on' : ''), disabled: busy, onClick: () => set('travel', o.id),
          }, o.name))),
          h('button', { type: 'button', className: 'ob-next', disabled: busy || !String(place).trim(), onClick: () => onSaveMany([['place', place], ['travel', value('travel') || '1-hour']]) }, 'Next'))
      }
      if (screen.kind === 'rtw') {
        return h(React.Fragment, null,
          h('h1', null, q('rtw').question),
          q('rtw').why ? h('p', { className: 'ob-why' }, q('rtw').why) : null,
          h('div', { className: 'ob-cards' }, opt('rtw').map((o) => h('button', {
            key: o.id, type: 'button', className: 'ob-pick' + (a.rtw === o.id ? ' on' : ''), disabled: busy,
            onClick: () => onSave('rtw', o.id),
          }, h('span', null, o.name), o.note ? h('small', null, o.note) : null))))
      }
      if (screen.kind === 'ask') {
        const qu = screen.q
        if (qu.kind === 'date') {
          return h(React.Fragment, null,
            h('p', { className: 'ob-kicker' }, screen.path.title),
            h('h1', null, qu.question),
            h('input', { className: 'ob-input', type: 'date', value: value(qu.key), autoFocus: true, onChange: (e) => set(qu.key, e.target.value) }),
            qu.optional_note ? h('p', { className: 'ob-why' }, qu.optional_note) : null,
            h('div', { className: 'ob-actions' },
              h('button', { type: 'button', className: 'ob-next', disabled: busy || !value(qu.key), onClick: () => onSave(qu.key, value(qu.key)) }, 'Next'),
              qu.optional ? h('button', { type: 'button', className: 'ob-link', disabled: busy, onClick: () => onJump(999) }, 'Skip') : null))
        }
        return h(React.Fragment, null,
          h('p', { className: 'ob-kicker' }, screen.path.title),
          h('h1', null, qu.question),
          h('div', { className: 'ob-chips' }, (qu.options || []).map((o) => h('button', {
            key: o.id, type: 'button', className: 'ob-chip' + (a[qu.key] === o.id ? ' on' : ''), disabled: busy, onClick: () => onSave(qu.key, o.id),
          }, o.name))))
      }
      if (screen.kind === 'done') {
        const has = a.cv || a.linkedin || a.last_role
        const showThree = open === 'none' || a.last_role
        return h(React.Fragment, null,
          showThree ? h('h1', null, copy.three_title || 'No problem. Three quick ones.') : h('h1', null, copy.title),
          !showThree && copy.why ? h('p', { className: 'ob-why' }, copy.why) : null,
          !showThree ? h('div', { className: 'ob-cards' },
            h('label', { className: 'ob-upload' }, copy.upload || 'Upload my CV', h('input', { type: 'file', accept: '.pdf,.doc,.docx,.txt,.md,.rtf', disabled: busy, onChange: (e) => { const f = e.target.files && e.target.files[0]; if (f) onPickFile(f); e.target.value = '' } })),
            h('button', { type: 'button', className: 'ob-pick', disabled: busy, onClick: () => setOpen('linkedin') }, h('span', null, copy.linkedin || 'Use my LinkedIn'), h('small', null, copy.linkedin_note || 'Paste the link')),
            h('button', { type: 'button', className: 'ob-pick', disabled: busy, onClick: () => setOpen('none') }, h('span', null, copy.none || "I don't have one"), h('small', null, copy.none_note || 'Three quick questions instead'))) : null,
          open === 'linkedin' && !a.linkedin ? h(React.Fragment, null,
            h('input', { className: 'ob-input', placeholder: 'https://www.linkedin.com/in/...', value: value('linkedin'), autoFocus: true, onChange: (e) => set('linkedin', e.target.value) }),
            h('button', { type: 'button', className: 'ob-next', disabled: busy || !String(value('linkedin')).trim(), onClick: () => onSave('linkedin', value('linkedin')) }, 'Next')) : null,
          showThree ? h(React.Fragment, null,
            h('input', { className: 'ob-input', placeholder: q('last_role').placeholder || 'Your last job, school or project', value: value('last_role'), autoFocus: true, onChange: (e) => set('last_role', e.target.value) }),
            h('input', { className: 'ob-input', placeholder: q('did_what').placeholder || 'What did you do there?', value: value('did_what'), onChange: (e) => set('did_what', e.target.value) }),
            h('input', { className: 'ob-input', placeholder: q('proud_of').question || 'Anything you are proud of?', value: value('proud_of'), onChange: (e) => set('proud_of', e.target.value) }),
            h('button', { type: 'button', className: 'ob-next', disabled: busy || !String(value('last_role')).trim(), onClick: () => onSaveMany([['last_role', value('last_role')], ['did_what', value('did_what')], ['proud_of', value('proud_of')]]) }, 'Next')) : null,
          has || reading || fileError ? h('div', { className: 'ob-files' },
            a.cv ? h('p', { className: 'ob-read' }, h('span', { className: 'tick' }, String.fromCharCode(10003)), (copy.read || 'Got it.'), ' ', a.cv) : null,
            reading ? h('p', { className: 'ob-read' }, copy.reading || 'Reading your CV...') : null,
            readState && readState.done ? h('p', { className: 'ob-read' }, h('span', { className: 'tick' }, String.fromCharCode(10003)), 'Hax has read your CV.') : null,
            fileError ? h('p', { className: 'ob-error' }, fileError) : null) : null,
          a.cv && !showThree ? h('button', { type: 'button', className: 'ob-next', disabled: busy, onClick: () => onJump(999) }, 'Next') : null)
      }
      if (screen.kind === 'want') {
        // Plan 016 section 1: the path's own lines come preselected, and "Help me decide" puts them back.
        const chosenPath = (flow.paths || []).find((p) => p.id === view.path) || {}
        const picked = text.want !== undefined ? text.want : a.want || chosenPath.first || []
        const toggle = (id) => set('want', picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])
        return h(React.Fragment, null,
          h('h1', null, copy.title),
          copy.why ? h('p', { className: 'ob-why' }, copy.why) : null,
          h('div', { className: 'ob-chips' }, (flow.lines || []).map((l) => h('button', {
            key: l.id, type: 'button', className: 'ob-chip' + (picked.includes(l.id) ? ' on' : ''), title: l.note, disabled: busy, onClick: () => toggle(l.id),
          }, l.name))),
          h('div', { className: 'ob-actions' },
            h('button', { type: 'button', className: 'ob-chip ghost', disabled: busy, onClick: () => set('want', chosenPath.first || []) }, copy.help || 'Help me decide')),
          h('button', { type: 'button', className: 'ob-next', disabled: busy || !picked.length, onClick: () => onSave('want', picked) }, 'Next'))
      }
      if (screen.kind === 'when') {
        const when = text.when !== undefined ? text.when : a.when
        const start = text.start !== undefined ? text.start : a.start
        return h(React.Fragment, null,
          h('h1', null, copy.title),
          h('div', { className: 'ob-chips' }, opt('when').map((o) => h('button', { key: o.id, type: 'button', className: 'ob-chip' + (when === o.id ? ' on' : ''), disabled: busy, onClick: () => set('when', o.id) }, o.name))),
          h('p', { className: 'ob-q' }, copy.start || q('start').question),
          h('div', { className: 'ob-chips' }, opt('start').map((o) => h('button', { key: o.id, type: 'button', className: 'ob-chip' + (start === o.id ? ' on' : ''), disabled: busy, onClick: () => set('start', o.id) }, o.name))),
          h('button', { type: 'button', className: 'ob-next', disabled: busy || !when, onClick: () => onSaveMany([['when', when], ['start', start]]) }, 'Next'))
      }
      if (screen.kind === 'doors') {
        const picked = text.doors !== undefined ? text.doors : a.doors || []
        const toggle = (id) => set('doors', picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])
        const callToAction = picked.length || String(value('never')).trim() ? 'Next' : 'Skip'
        return h(React.Fragment, null,
          h('h1', null, copy.title),
          copy.why ? h('p', { className: 'ob-why' }, copy.why) : null,
          h('div', { className: 'ob-chips' }, (flow.doors || []).map((d) => h('button', { key: d.id, type: 'button', className: 'ob-chip' + (picked.includes(d.id) ? ' on' : ''), disabled: busy, onClick: () => toggle(d.id) }, d.name))),
          h('p', { className: 'ob-q' }, copy.never),
          h('input', { className: 'ob-input', placeholder: 'For example night shifts, or sales', value: value('never'), onChange: (e) => set('never', e.target.value) }),
          h('button', { type: 'button', className: 'ob-next', disabled: busy, onClick: () => onSaveMany([['doors', picked], ['never', value('never')]]) }, callToAction))
      }
      if (screen.kind === 'understood') {
        return h(React.Fragment, null,
          h('h1', null, copy.title),
          h('div', { className: 'ob-rows' }, onboardingSummary(view).map((r) => h('div', { key: r.id, className: 'ob-row' },
            h('span', { className: 'tick' }, String.fromCharCode(10003)),
            h('span', { className: 'grow' }, r.text),
            h('button', { type: 'button', className: 'ob-link', disabled: busy, onClick: () => onJump(onboardingScreens(view).findIndex((s) => s.id === r.id), -1) }, 'Edit')))),
          h('button', { type: 'button', className: 'ob-next', disabled: busy, onClick: () => onSave('understood', true) }, copy.cta || "That's right"))
      }
      if (screen.kind === 'may') {
        return h(React.Fragment, null,
          h('h1', null, copy.title),
          h('p', { className: 'ob-lead' }, copy.lead),
          h('div', { className: 'ob-rows' }, (copy.rows || []).map((t) => h('div', { key: t, className: 'ob-row' },
            h('span', { className: 'grow' }, t), h('span', { className: 'note' }, copy.note || 'Ask me first')))),
          h('button', { type: 'button', className: 'ob-next', disabled: busy, onClick: () => onSave('may', true) }, copy.cta || 'Next'))
      }
      if (screen.kind === 'deck') {
        return h(FirstThree, { view, copy, busy, finding: finding === true, onFind, onDeckAnswer, onFinish })
      }
      return null
    }


    // Plan 016 S2: the page. Every answer is one op, then the view is re-read; a reload lands on the same card.
    function OnboardingPage({ useCampaign, reload, select, hooks, openHome }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const motionPref = hooks && hooks.motion ? hooks.motion((m) => m) : 'Full'
      const { motion, AnimatePresence } = motionLib()
      const view = data && data.onboarding
      const screens = React.useMemo(() => onboardingScreens(view), [view && view.path, view && view.next, view && view.flow, view && view.answers])
      const [idx, setIdx] = React.useState(null)
      const [dir, setDir] = React.useState(1)
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState(null)
      const [reading, setReading] = React.useState(false)
      const [fileError, setFileError] = React.useState(null)
      const [finding, setFinding] = React.useState(false)
      const startedFirst = React.useRef(false)
      // Plan 016 S3: Hax reads the CV in a chat of its own while the person carries on. The mark reads until the model
      // the reading drafts appears in the view, so the page never guesses when it is done.
      const [readState, setReadState] = React.useState(null)
      const startedRead = React.useRef(false)
      React.useEffect(() => { if (idx === null && screens.length) setIdx(onboardingAt(view)) }, [screens.length, view && view.next])
      const at = Math.min(idx === null ? 0 : idx, Math.max(0, screens.length - 1))
      const screen = screens[at]
      const reloadNow = async () => { try { if (reload) await reload() } catch {} }
      const advance = () => { setDir(1); setIdx((i) => Math.min(screens.length - 1, (i === null ? at : i) + 1)) }
      const post = async (key, value) => {
        setBusy(true); setError(null)
        try {
          await callOp(key === 'path' ? { op: 'onboard_path', path: value } : { op: 'onboard_answer', key, value })
          return true
        } catch (e) { setError(String(e && e.message ? e.message : e)); return false } finally { setBusy(false) }
      }
      const onSave = async (key, value) => { if (await post(key, value)) { advance(); await reloadNow() } }
      const onSaveMany = async (pairs) => {
        for (const pair of pairs) { if (pair[1] === undefined || pair[1] === null || pair[1] === '') continue; if (!(await post(pair[0], pair[1]))) return }
        advance(); await reloadNow()
      }
      const onJump = (to, forward = true) => {
        if (to === 999) { advance(); return }
        if (to < 0) { if (select) select(null); return }
        if (to < 0 || to >= screens.length) return
        setDir(forward ? 1 : -1); setIdx(to)
      }
      const go = (d) => { setDir(d > 0 ? 1 : -1); setIdx(Math.max(0, Math.min(screens.length - 1, at + d))) }
      // S5: the deck's three answers. Right starts Hax packing the role (a task, nothing is sent), left keeps it for
      // later, down bins it and records the kind.
      const onDeckAnswer = async (role, how) => {
        try {
          if (how === 'right') await callOp({ op: 'onboard_pack', app_id: role.app_id })
          else if (how === 'left') await callOp({ op: 'later', app_id: role.app_id, reason: 'Not now (the owner, from the setup deck)' })
          else await callOp({ op: 'never_kind', app_id: role.app_id, reason: 'Never this kind (the owner, from the setup deck)' })
          await reloadNow()
        } catch (e) { setError(String(e && e.message ? e.message : e)) }
      }
      const onFinish = async () => {
        setBusy(true); setError(null)
        try {
          await callOp({ op: 'onboard_finish' })
          await reloadNow()
          if (typeof openHome === 'function') openHome()
          else if (select) select(null)
        } catch (e) { setError(String(e && e.message ? e.message : e)) } finally { setBusy(false) }
      }
      const onFind = async () => {
        setFinding(true); setError(null)
        try { await callOp({ op: 'onboard_first' }) } catch (e) { setError(String(e && e.message ? e.message : e)) } finally { setFinding(false) }
      }
      // While the deck is open, start the first-three task once when there is nothing to show, and re-read every few
      // seconds so the cards appear without a reload.
      React.useEffect(() => {
        if (!screen || screen.id !== 'deck') return
        const roles = (view && view.first && view.first.roles) || []
        if (roles.length || startedFirst.current) return
        startedFirst.current = true
        setFinding(true)
        callOp({ op: 'onboard_first' })
          .catch((e) => setError(String(e && e.message ? e.message : e)))
          .finally(() => setFinding(false))
      }, [screen && screen.id, view && view.first && view.first.roles.length])
      React.useEffect(() => {
        if (!screen || screen.id !== 'deck') return
        const t = setInterval(() => { reloadNow() }, 4000)
        return () => clearInterval(t)
      }, [screen && screen.id])
      const startRead = async () => {
        if (startedRead.current) return
        startedRead.current = true
        setReading(true)
        setReadState({ done: false, at: Date.now(), revision: (view && view.model && view.model.revision) || 0 })
        try { await callOp({ op: 'onboard_read' }) } catch (e) { setError(String(e && e.message ? e.message : e)) }
      }
      React.useEffect(() => {
        if (!readState || readState.done) return
        const revision = (view && view.model && view.model.revision) || 0
        if (revision > readState.revision) { setReadState({ ...readState, done: true }); setReading(false); return }
        const t = setTimeout(() => { reloadNow() }, 3000)
        return () => clearTimeout(t)
      }, [readState, view && view.model && view.model.revision])
      const onPickFile = (file) => {
        setFileError(null); setReading(true)
        const reader = new FileReader()
        reader.onerror = () => { setReading(false); setFileError('That file could not be read.') }
        reader.onload = async () => {
          try {
            const base64 = String(reader.result).split(',')[1] || ''
            const res = await fetch('/haxjobs/document', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: file.name, base64 }) })
            const out = await res.json().catch(() => ({}))
            if (!res.ok || !out.ok) throw new Error(out.error || 'The file was not kept (' + res.status + ')')
            const stored = out.document && out.document.stored ? out.document.stored : file.name
            if (await post('cv', stored)) { advance(); await reloadNow(); await startRead() }
          } catch (e) { setFileError(String(e && e.message ? e.message : e)) } finally { setReading(false) }
        }
        reader.readAsDataURL(file)
      }
      if (!view || !screens.length) {
        return h(MotionRoot, { pref: motionPref },
          h('div', { className: 'hx-theme ob-flow', 'data-page': 'onboarding' },
            h(HxStyleTag), h('style', null, ONBOARD_CSS),
            h('div', { className: 'ob-stage' },
              h('div', { className: 'ob-mark' }, h(HaxMark, { size: 52, state: 'working' })),
              h('p', { className: 'ob-lead' }, data && data.loading ? 'Getting your setup ready...' : 'Hax has no setup to read for this person yet.'))))
      }
      const pct = screens.length > 1 ? Math.round((at / (screens.length - 1)) * 100) : 0
      const markState = busy || reading ? 'working' : screen.id === 'deck' ? 'needs' : 'idle'
      return h(MotionRoot, { pref: motionPref },
        h('div', { className: 'hx-theme ob-flow', 'data-page': 'onboarding' },
          h(HxStyleTag), h('style', null, ONBOARD_CSS),
          h('div', { className: 'ob-bar' }, h(motion.span, { initial: { width: 0 }, animate: { width: pct + '%' }, transition: MOTION.fast })),
          h('header', { className: 'ob-top' },
            at > 0 && screen.id !== 'deck'
              ? h('button', { type: 'button', className: 'ob-icon', onClick: () => go(-1), 'aria-label': 'Back' }, String.fromCharCode(8592))
              : h('span', { className: 'ob-spacer' }),
            h('button', { type: 'button', className: 'ob-skip', onClick: () => { if (select) select(null) } }, 'Finish later')),
          h('div', { className: 'ob-stage' },
            h('div', { className: 'ob-mark' }, h(HaxMark, { size: screen.id === 'hello' ? 72 : 44, state: markState })),
            h(AnimatePresence, { mode: 'wait', custom: dir },
              h(motion.div, {
                key: screen.id, className: 'ob-card', custom: dir,
                initial: { opacity: 0, x: 40 * dir }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -40 * dir }, transition: MOTION.enter,
              },
                error ? h('p', { className: 'ob-error', role: 'alert' }, error) : null,
                h(OnboardingCard, { view, screen, busy, reading, readState, fileError, onSave, onSaveMany, onJump, onPickFile, onDeckAnswer, onFinish, finding, onFind }))))))
    }

    // Plan 016: setup is its own page now, opened at start while onboarding.json is not done (pages/apply.js). Today is
    // Today, so the rail's Today never turns into a wizard.
    function TodayPage(props) { return h(TodayView, props) }

    function TodayView({ useCampaign, useTheme, useSessions, useWorkspaces, useSessionStatus, SessionProvider, renderSlot, retain, openChat: openChatProp, select, reload }) {
      const data = useCampaign((s) => s)
      const today = data.today
      const [currentId, setCurrentId] = React.useState(null)
      const [sent, setSent] = React.useState(loadSent())
      const [busy, setBusy] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [dossier, setDossier] = React.useState(null)
      const [ops, setOps] = React.useState(loadOps())
      // 017k: a card an operation took off Today stays for the day, done, so its Undo and its task stay in reach.
      const listed = today ? [...(today.consultations ?? []), ...(today.more ?? [])] : []
      const kept = Object.entries(ops).filter(([id, o]) => o?.card && !listed.some((c) => c.id === id)).map(([, o]) => o.card)
      const all = [...listed, ...kept]
      const open = all.filter((c) => !sent[c.id])
      const needs = openCount(today, sent)
      // 017k: with nothing chosen, a card whose task Hax is running now comes first, so a refresh lands back on it.
      const running = all.find((c) => ops[c.id]?.kind === 'task' && Date.now() - Date.parse(ops[c.id].at ?? '') < 30 * 60000)
      const current = all.find((c) => c.id === currentId) ?? running ?? open[0] ?? all[0] ?? null
      const due = open.filter((c) => c.due).length
      const hour = new Date().getHours()
      const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
      const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
      const nextSteps = (data.next?.steps ?? []).filter((s) => s.state === 'replied' || s.due).slice(0, 4)
      // 017k: an answer that is an operation runs in hj through the route; one that opens a paper opens it.
      const runOp = async (c, name, appId) => {
        setBusy(c.id); setError(null)
        try {
          const out = await callOp({ op: name, app_id: appId })
          const card = { id: c.id, app_id: c.app_id, kind: c.kind, kind_label: c.kind_label, title: c.title, why: c.why ?? null }
          if (out.kind === 'task') setOps(keepOp(c.id, { kind: 'task', op: name, app_id: appId, sessionId: out.sessionId, title: out.title, result: out.result, card }))
          else setOps(keepOp(c.id, { kind: 'instant', op: name, app_id: appId, said: out.said, undo: out.undo, card }))
          setCurrentId(c.id)
          setSent(markSent(c.id))
          reload?.()
        } catch (err) { setError({ id: c.id, message: String(err.message ?? err) }) } finally { setBusy(null) }
      }
      const undo = async (c) => {
        const o = ops[c.id]
        if (!o?.undo) return
        setBusy(c.id); setError(null)
        try {
          await callOp({ op: o.undo, app_id: o.app_id })
          setOps(keepOp(c.id, null)); setSent(unmarkSent(c.id)); reload?.()
        } catch (err) { setError({ id: c.id, message: String(err.message ?? err) }) } finally { setBusy(null) }
      }
      const stop = async (c) => {
        const o = ops[c.id]
        if (!o?.sessionId) return
        try { await callOp({ stop: o.sessionId }) } catch (err) { setError({ id: c.id, message: String(err.message ?? err) }) }
      }
      const forget = (c) => { setOps(keepOp(c.id, null)); setSent(unmarkSent(c.id)) }
      const nextCard = (c) => { const after = all.find((x) => x.id !== c.id && !sent[x.id]); setCurrentId(after?.id ?? null) }
      const send = async (c, a) => {
        if (a?.open) { setDossier({ id: c.app_id, title: c.title, focus: a.open }); return }
        if (a?.op?.name) return runOp(c, a.op.name, a.op.app_id ?? c.app_id)
        if (!a?.reply) return
        setBusy(c.id); setError(null)
        try {
          await postAnswer(homeId() || undefined, a.reply)
          setSent(markSent(c.id))
          const after = all.find((x) => x.id !== c.id && !sent[x.id])
          setCurrentId(after?.id ?? null)
        } catch (err) {
          if (err.status === 409) {
            // The chat is not live: open a chat with the answer drafted, so one press sends it.
            startTask(a.reply)
            select(null)
            setError({ id: c.id, message: 'The chat was not open. I put the answer in the composer; press Send.' })
          } else setError({ id: c.id, message: String(err.message ?? err) })
        } finally { setBusy(null) }
      }
      const wrong = (c) => { startTask(`That’s wrong about ${c.title}: `); select(null) }
      const talk = () => { const id = homeId(); if (id) openChat(id); select(null) }
      const head = needs
        ? `${needs === 1 ? 'One thing needs you' : `${needs} things need you`}. ${due ? (due === 1 ? 'One has a time on it.' : `${due} have a time on them.`) : 'None has a time on it.'}`
        : 'Nothing else needs you today.'
      return h(HxPage, { id: 'today', useTheme, useSessions, useWorkspaces, useSessionStatus, select },
        h('header', { className: 'hx-head' },
          h('p', { className: 'hx-date' }, date),
          h('h1', { className: 'hx-title' }, `${hello}.`),
          h('p', { className: 'hx-sub', 'aria-live': 'polite' }, head)),
        h('div', { className: 'hx-today' },
          h('div', { className: 'hx-today-main' },
            current ? h(ConsultCard, { c: current, name: roleName(current.app_id, data.roles?.roles), sent: sent[current.id], busy: busy === current.id,
              op: ops[current.id] ?? null, onUndo: () => undo(current), onStop: () => stop(current), onForget: () => forget(current), onNext: () => nextCard(current),
              onRetry: () => { const o = ops[current.id]; if (o?.op) runOp(current, o.op, o.app_id) },
              onOpenPaper: (file) => setDossier({ id: current.app_id, title: current.title, focus: file }), onOpenChat: (id) => { (openChatProp ?? openChat)(id); select(null) },
              lane: { useSessions, useWorkspaces, useSessionStatus, SessionProvider, renderSlot, retain, reload }, error: error?.id === current.id ? error.message : null, onAnswer: (a) => send(current, a), onWrong: () => wrong(current), onTalk: talk, onDossier: () => setDossier({ id: current.app_id, title: current.title }), onLink: () => { const url = current.link; if (url) globalThis.open?.(url, '_blank', 'noopener') }, canDossier: isRoleId(current.app_id) })
              : h('div', { className: 'hx-consult' }, h('p', { className: 'hx-muted' }, data.loading || !today ? 'Reading your search…' : 'Nothing is waiting. I’ll bring you the next thing that needs you.')),
            h('section', { 'aria-labelledby': 'hx-queue' },
              h('div', { className: 'hx-queue-head' },
                h('h2', { className: 'hx-label', id: 'hx-queue' }, 'Today, by time'),
                h('span', { className: 'hx-faint', style: { fontSize: 'var(--t-s)' } }, `${all.length - open.length} of ${all.length} done`)),
              h('div', { className: 'hx-queue' },
                all.map((c) => h('button', {
                  key: c.id, type: 'button', className: 'hx-q-item', 'aria-current': c.id === current?.id ? 'true' : undefined,
                  onClick: () => { setCurrentId(c.id); setError(null) },
                },
                  h('span', { className: 'hx-q-kind' }, c.kind_label ?? c.kind ?? 'Hax'),
                  h('span', { className: 'hx-q-title' }, h('b', null, c.title), h('span', null, c.why ?? '')),
                  h('span', { className: 'hx-q-when' }, sent[c.id] ? 'Done' : (c.when ?? (c.due ? when(c.due) : 'No rush'))))))),
          ),
          h('aside', { className: 'hx-aside', 'aria-label': 'What Hax did and will do' },
            h('section', { className: 'hx-report' },
              h('h2', { className: 'hx-label' }, 'Since you last looked'),
              h('p', { className: 'hx-report-text' }, reportText(today?.report)),
              h('p', { className: 'hx-since' }, today?.report?.since ? `Last looked: ${when(today.report.since)}` : 'Read from your search just now.')),
            h('section', { className: 'hx-report' },
              h('h2', { className: 'hx-label' }, 'What I’ll do next'),
              h('ul', { className: 'hx-next-list' }, nextSteps.length
                ? nextSteps.map((s) => h('li', { key: s.app_id + s.step },
                  h('span', { className: `hx-next-when${s.due ? ' now' : ''}` }, s.due ? when(s.due) : 'Next'),
                  h('span', { className: 'hx-next-what' }, `${roleName(s.app_id, data.roles?.roles)} · ${shortStep(s.step)}`)))
                : h('li', null, h('span', { className: 'hx-next-when' }, 'Now'), h('span', { className: 'hx-next-what' }, 'Keep reading your search.')))))),
        dossier ? h(DossierSheet, { id: dossier.id, title: dossier.title, focus: dossier.focus, onClose: () => setDossier(null) }) : null)
    }

    /** 017k: the card after an instant operation: what hj did, in words, with its undo. */
    function OpDone({ op, busy, onUndo, onNext }) {
      return h('div', { className: 'hx-op', role: 'status' },
        h('div', { className: 'hx-op-head' }, h(Icon, { name: 'tick' }), h('span', { className: 'hx-label' }, 'Done'), h('span', null, op.said ?? 'Done')),
        h('p', { className: 'hx-src' }, 'Written to your search now, by you. No chat was needed.'),
        h('div', { className: 'hx-actions' },
          h('button', { type: 'button', className: 'hx-btn hx-primary', onClick: onNext }, 'Next'),
          op.undo ? h('button', { type: 'button', className: 'hx-btn hx-quiet', disabled: busy, onClick: onUndo }, busy ? 'Undoing…' : 'Undo') : null))
    }

    /**
     * 017k: the card while a task runs: Hax works in a chat of its own, in the background. Its steps show here from the
     * chat's own to-do list (the haxjobs.task projection); Stop ends it, and the chat is one click away as the trace.
     * When it ends, the result file is looked for in the role's papers.
     */
    function OpTask({ op, lane, onStop, onForget, onRetry, onOpenPaper, onOpenChat }) {
      const { useSessions, useWorkspaces, useSessionStatus, SessionProvider, renderSlot, retain, reload } = lane ?? {}
      const list = useSessions ? useSessions((s) => s) : null
      const statuses = useSessionStatus ? useSessionStatus((s) => s) : null
      const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null
      const row = chatRows({ list, workspaces, statuses, workspace: config().workspace }).find((r) => r.id === op.sessionId) ?? null
      const [ref, setRef] = React.useState(null)
      React.useEffect(() => {
        if (!retain || !op.sessionId) return undefined
        let held = null
        try { held = retain(op.sessionId); setRef(held) } catch { setRef(null) }
        return () => { held?.release?.() }
      }, [op.sessionId])
      const seen = React.useRef(false)
      if (row?.state === 'running' || row?.state === 'waiting') seen.current = true
      const age = Date.now() - Date.parse(op.at ?? '')
      const ended = Boolean(row) && row.state !== 'running' && row.state !== 'waiting' && (seen.current || age > 20000)
      const [found, setFound] = React.useState(null)
      const file = String(op.result ?? '').split('/').pop()
      React.useEffect(() => {
        if (!ended || !op.app_id) return undefined
        let live = true
        globalThis.fetch(`/haxjobs/read?q=role&app=${encodeURIComponent(op.app_id)}`, { headers: { accept: 'application/json' } })
          .then((r) => r.json())
          .then((b) => { if (live) setFound(Boolean(b?.data?.papers?.some((p) => p.name === file))) })
          .catch(() => { if (live) setFound(false) })
        reload?.()
        return () => { live = false }
      }, [ended, op.app_id, file])
      const state = !ended ? (row?.state === 'waiting' ? 'waiting' : 'live') : found === null ? 'checking' : found ? 'done' : 'failed'
      const words = {
        live: ['Hax is on it', 'Working in the background. You can leave this page; the steps keep going.'],
        waiting: ['Hax needs you', 'It stopped to ask something in its chat.'],
        checking: ['Finished', 'Looking for the result…'],
        done: ['Ready', `${file} is written, in this role's papers.`],
        failed: ['Not written', `Hax ended without writing ${file}. The chat says why.`],
      }[state]
      return h('div', { className: 'hx-op', role: 'status', 'aria-live': 'polite' },
        h('div', { className: `hx-op-head${state === 'live' || state === 'waiting' ? ' live' : state === 'failed' ? ' failed' : ''}` },
          state === 'done' ? h(Icon, { name: 'tick' }) : null,
          h('span', { className: 'hx-label' }, words[0]), h('span', null, op.title ?? 'Hax task')),
        h('p', { className: 'hx-src' }, words[1]),
        ref && SessionProvider && renderSlot ? h(SessionProvider, { session: ref }, renderSlot('haxjobs.oplane', { row })) : null,
        h('div', { className: 'hx-actions' },
          state === 'done' ? h('button', { type: 'button', className: 'hx-btn hx-primary', onClick: () => onOpenPaper(file) }, 'Open it') : null,
          state === 'live' ? h('button', { type: 'button', className: 'hx-btn', onClick: onStop }, 'Stop') : null,
          h('button', { type: 'button', className: `hx-btn${state === 'waiting' || state === 'failed' ? ' hx-primary' : ' hx-quiet'}`, onClick: () => onOpenChat(op.sessionId) }, 'Open the chat'),
          ended ? h('button', { type: 'button', className: 'hx-btn hx-quiet', onClick: state === 'failed' ? onRetry : onForget }, state === 'failed' ? 'Try again' : 'Clear') : null))
    }

    /** 017k: a task's steps on its card, from the chat's own projection (rendered inside that chat's SessionProvider). */
    function OpSteps({ useProjection, row }) {
      const task = taskOf(useProjection ? useProjection('haxjobs.task') : undefined)
      const steps = task?.steps ?? []
      const running = row?.state === 'running' || Boolean(task?.running)
      const acts = (list) => (list ?? []).slice(-3).map((a, i) => h('span', { className: 'did', key: i }, `${a.verb} ${a.target}${a.failed ? ' (failed)' : ''}`))
      if (!steps.length) return h('div', { className: 'hx-steps' }, h('div', { className: `hx-step${running ? ' live' : ''}` }, h('span', { className: 'dot' }), h('span', null, running ? 'Reading and planning…' : 'No steps were listed.', acts(task?.before?.actions))))
      return h('div', { className: 'hx-steps' }, steps.map((st, i) => {
        const live = st.status === 'in_progress'
        const cls = st.status === 'completed' ? 'done' : live ? 'live' : st.status === 'failed' ? 'failed' : 'todo'
        return h('div', { className: `hx-step ${cls}`, key: i }, h('span', { className: 'dot' }), h('span', null, h('span', null, st.text), live ? acts(st.actions) : null))
      }))
    }

    function ConsultCard({ c, name, sent, busy, error, onAnswer, onWrong, onTalk, onDossier, onLink, canDossier, op, onUndo, onStop, onForget, onRetry, onNext, onOpenPaper, onOpenChat, lane }) {
      const answers = (c.answers ?? []).filter((a) => a.reply || a.op || a.open || a.primary)
      if (sent && op) {
        return h('article', { className: 'hx-consult', 'aria-labelledby': 'hx-c-title' },
          h('div', { className: 'hx-c-top' }, h('span', { className: 'hx-kind' }, c.kind_label ?? 'Hax')),
          h('div', { className: 'hx-c-head' }, h('h2', { className: 'hx-c-title', id: 'hx-c-title' }, c.title), c.why ? h('p', { className: 'hx-c-line' }, c.why) : null),
          op.kind === 'task'
            ? h(OpTask, { op, lane, onStop, onForget, onRetry, onOpenPaper, onOpenChat })
            : h(OpDone, { op, busy, onUndo, onNext }),
          error ? h('p', { className: 'hx-src', role: 'alert' }, error) : null)
      }
      if (sent) {
        return h('article', { className: 'hx-consult', 'aria-labelledby': 'hx-c-title' },
          h('div', { className: 'hx-c-top' }, h('span', { className: 'hx-kind' }, c.kind_label ?? 'Hax')),
          h('div', { className: 'hx-c-head' }, h('h2', { className: 'hx-c-title', id: 'hx-c-title' }, c.title), c.why ? h('p', { className: 'hx-c-line' }, c.why) : null),
          h('div', { className: 'hx-answered', role: 'status' },
            h('div', { className: 'hx-answered-you' }, h(Icon, { name: 'tick' }), h('span', { className: 'hx-label' }, 'You answered'), h('span', null, 'Sent to Hax')),
            h('p', { className: 'hx-answered-hax' }, 'Hax has your answer. What it does next shows in your search, and it will bring you the next thing that needs you.'),
            h('div', { className: 'hx-actions' },
              h('button', { type: 'button', className: 'hx-btn hx-primary', onClick: onTalk }, 'See what Hax says'),
              h('button', { type: 'button', className: 'hx-btn hx-quiet', onClick: onTalk }, 'Change it in Talk'))))
      }
      return h('article', { className: 'hx-consult', 'aria-labelledby': 'hx-c-title' },
        h('div', { className: 'hx-c-top' },
          h('span', { className: 'hx-kind' }, c.kind_label ?? 'Hax'),
          c.due ? h('span', { className: 'hx-c-due' }, h(Icon, { name: 'clock' }), ' ', c.when ?? when(c.due)) : null),
        h('div', { className: 'hx-c-head' },
          h('h2', { className: 'hx-c-title', id: 'hx-c-title' }, c.title),
          c.why ? h('p', { className: 'hx-c-line' }, c.why) : null),
        h('div', { className: 'hx-why' },
          h('p', null, KIND_WHY[c.kind] ?? 'Hax brought this to you because it needs you.'),
          h('p', { className: 'hx-src' }, c.app_id ? `From your search: ${name}` : 'From your search')),
        h('div', { className: 'hx-actions' },
          answers.map((a, i) => h('button', {
            key: i, type: 'button', className: `hx-btn${a.primary || i === 0 ? ' hx-primary' : ''}`,
            disabled: busy || !(a.reply || a.op || a.open), onClick: () => onAnswer(a),
          }, a.label)),
          h('button', { type: 'button', className: 'hx-wrong', onClick: onWrong }, 'That’s wrong')),
        error ? h('p', { className: 'hx-src', role: 'alert' }, error) : null,
        h('div', { className: 'hx-foot-row' },
          canDossier ? h('button', { type: 'button', className: 'hx-link', onClick: onDossier }, 'Open the dossier') : null,
          c.link ? h('button', { type: 'button', className: 'hx-link', onClick: onLink }, 'Open the link') : null,
          h('span', null, busy ? 'Sending…' : 'Nothing else is waiting on this.')))
    }

    const PAPER_LABELS = { 'interview.md': 'Interview notes', 'fit.md': 'Why it fits', 'SEND.md': 'What goes out' }
    function DossierSheet({ id, title, focus, onClose }) {
      const ref = React.useRef(null)
      const [papers, setPapers] = React.useState(null)
      const [error, setError] = React.useState(null)
      React.useEffect(() => {
        const opener = typeof document !== 'undefined' ? document.activeElement : null
        const d = ref.current
        if (d && !d.open) d.showModal()
        let live = true
        globalThis.fetch(`/haxjobs/read?q=role&app=${encodeURIComponent(id)}`, { headers: { accept: 'application/json' } })
          .then((r) => r.json())
          .then((b) => { if (!live) return; if (b.ok) setPapers(b.data.papers ?? []); else setError(b.error ?? 'could not read the papers') })
          .catch((e) => { if (live) setError(String(e?.message ?? e)) })
        return () => { live = false; if (d?.open) d.close(); if (opener?.isConnected) opener.focus() }
      }, [id])
      const by = Object.fromEntries((papers ?? []).map((p) => [p.name, p.text]))
      const block = (name, label, paper = false) => by[name]
        ? h('section', { className: 'hx-dos-sect', key: name }, h('h3', null, label),
          // 017k: the papers read as documents (the canvas's own markdown reader), not as raw text.
          paper ? h('div', { className: 'hx-advert' }, by[name]) : h('div', { className: 'hx-dos-paper' }, h(Paper, { text: by[name] })))
        : null
      return h('dialog', { className: 'hx-sheet', ref, onClose, onCancel: (e) => { e.preventDefault(); onClose() }, onClick: (e) => { if (e.target === ref.current) onClose() } },
        h('div', { className: 'hx-sheet-bar' },
          h('span', { className: 'hx-label' }, 'Dossier'),
          h('button', { type: 'button', className: 'hx-sheet-close', onClick: onClose, 'aria-label': 'Close' }, h(Icon, { name: 'close' }))),
        h('div', { className: 'hx-sheet-body' },
          h('h2', { className: 'hx-dos-title' }, title ?? roleTitle(id)),
          h('p', { className: 'hx-dos-stands' }, 'Everything Hax knows about this one, and everything that went out.'),
          error ? h('p', { className: 'hx-src', role: 'alert' }, error) : null,
          !papers ? h('p', { className: 'hx-muted' }, 'Reading the papers…') : null,
          papers && !papers.length ? h('p', { className: 'hx-muted' }, 'No papers yet for this one. Hax writes them when it packs the application.') : null,
          // 017k: a paper an operation just wrote, or a card asked for, comes first.
          focus ? block(focus, (PAPER_LABELS[focus] ?? focus)) : null,
          focus !== 'fit.md' ? block('fit.md', 'Why it fits') : null,
          block('SEND.md', 'What goes out'),
          block('answers.md', 'Form answers'),
          focus !== 'interview.md' ? block('interview.md', 'Interview notes') : null,
          block('cover.md', 'Cover note'),
          block('cv.md', 'Your CV for this'),
          block('posting.md', 'The advert', true)))
    }

    function SearchView({ useCampaign, useTheme, useSessions, useWorkspaces, useSessionStatus, select }) {
      const data = useCampaign((s) => s)
      const [tab, setTab] = React.useState('roles')
      const [dossier, setDossier] = React.useState(null)
      const steps = data.next?.steps ?? []
      const groups = [['replied', 'Heard back'], ['waiting', 'Sent'], ['to_send', 'Ready']].map(([state, label]) => ({ state, label, rows: steps.filter((s) => s.state === state) })).filter((g) => g.rows.length)
      const contacts = data.people?.contacts ?? []
      const roles = data.brief?.roles ?? {}
      return h(HxPage, { id: 'search', useTheme, useSessions, useWorkspaces, useSessionStatus, select },
        h('header', { className: 'hx-head' },
          h('h1', { className: 'hx-title' }, 'Your search'),
          h('p', { className: 'hx-sub' }, 'Every role by where it stands. Each one opens to its papers.')),
        h('div', { className: 'hx-tabs', role: 'tablist', 'aria-label': 'Your search' },
          h('button', { type: 'button', className: 'hx-tab', role: 'tab', 'aria-selected': tab === 'roles', onClick: () => setTab('roles') }, 'Roles'),
          h('button', { type: 'button', className: 'hx-tab', role: 'tab', 'aria-selected': tab === 'book', onClick: () => setTab('book') }, 'Employers, people, agencies')),
        tab === 'roles' ? h('div', null,
          groups.length ? groups.map((g) => h('section', { className: 'hx-stage', key: g.state },
            h('div', { className: 'hx-stage-head' }, h('h2', null, g.label), h('span', null, String(g.rows.length))),
            g.rows.map((s) => h('button', { key: s.app_id, type: 'button', className: 'hx-role', onClick: () => setDossier({ id: s.app_id, title: roleName(s.app_id, data.roles?.roles) }) },
              h('span', { className: 'hx-role-name' }, h('b', null, roleName(s.app_id, data.roles?.roles)), h('span', null, s.state === 'replied' ? 'Waiting on you' : s.state === 'waiting' ? 'Out' : 'Ready to send')),
              h('span', { className: 'hx-role-stands' }, shortStep(s.step)),
              h('span', { className: 'hx-role-when' }, s.due ? when(s.due) : 'Open'))))) : h('p', { className: 'hx-muted' }, data.loading ? 'Reading your search…' : 'Nothing in flight yet.'),
          h('p', { className: 'hx-faint', style: { fontSize: 'var(--t-s)', marginTop: 'var(--s5)' } },
            `${roles.skipped ?? 0} skipped, ${roles.closed ?? 0} closed, ${roles.saved ?? 0} saved, ${roles.held ?? 0} in the bin.`))
          : h('div', null,
            contacts.length ? contacts.map((c) => h('div', { className: 'hx-book-row', key: c.id },
              h('b', null, c.name ?? c.id), h('span', { className: 'k' }, c.stage ?? ''), h('span', { className: 'n' }, [c.role, c.company].filter(Boolean).join(', '), c.next?.action ? ` · ${c.next.action}` : '')))
              : h('p', { className: 'hx-muted' }, 'No people in the book yet.')),
        dossier ? h(DossierSheet, { id: dossier.id, title: dossier.title, onClose: () => setDossier(null) }) : null)
    }

    /** A CV's markdown as the page, without the claim tags or the HTML comments. */
    function CvText({ text }) {
      const clean = String(text ?? '').replace(/<!--[\s\S]*?-->/g, '')
      const out = []
      let para = []
      const flush = () => { if (para.length) { out.push(h('p', { key: out.length }, para.join(' '))); para = [] } }
      for (const raw of clean.split('\n')) {
        const line = raw.trim()
        if (!line) { flush(); continue }
        if (line.startsWith('### ')) { flush(); out.push(h('h5', { key: out.length }, line.slice(4))); continue }
        if (line.startsWith('## ')) { flush(); out.push(h('h4', { key: out.length }, line.slice(3))); continue }
        if (line.startsWith('# ')) { flush(); out.push(h('h3', { key: out.length }, line.slice(2))); continue }
        if (/^[-*] /.test(line)) { flush(); out.push(h('p', { key: out.length, className: 'li' }, `• ${line.slice(2)}`)); continue }
        para.push(line)
      }
      flush()
      return h('div', { className: 'hx-cv-text hx-cv-paper' }, out)
    }

    function CvSheet({ name, onClose }) {
      const ref = React.useRef(null)
      const [doc, setDoc] = React.useState(null)
      const [error, setError] = React.useState(null)
      React.useEffect(() => {
        const opener = typeof document !== 'undefined' ? document.activeElement : null
        const d = ref.current
        if (d && !d.open) d.showModal()
        let live = true
        globalThis.fetch(`/haxjobs/read?q=cv&name=${encodeURIComponent(name)}`, { headers: { accept: 'application/json' } })
          .then((r) => r.json())
          .then((b) => { if (!live) return; if (b.ok) setDoc(b.data); else setError(b.error ?? 'could not read the CV') })
          .catch((e) => { if (live) setError(String(e?.message ?? e)) })
        return () => { live = false; if (d?.open) d.close(); if (opener?.isConnected) opener.focus() }
      }, [name])
      return h('dialog', { className: 'hx-sheet hx-wide', ref, onClose, onCancel: (e) => { e.preventDefault(); onClose() }, onClick: (e) => { if (e.target === ref.current) onClose() } },
        h('div', { className: 'hx-sheet-bar' },
          h('span', { className: 'hx-label' }, 'Your CV, line by line'),
          h('button', { type: 'button', className: 'hx-sheet-close', onClick: onClose, 'aria-label': 'Close' }, h(Icon, { name: 'close' }))),
        h('div', { className: 'hx-sheet-body' },
          h('h2', { className: 'hx-dos-title' }, doc?.label ?? 'Your CV'),
          h('p', { className: 'hx-dos-stands' }, 'The CV Hax writes from your record, beside the page it prints as.'),
          error ? h('p', { className: 'hx-src', role: 'alert' }, error) : null,
          h('div', { className: 'hx-cv' },
            doc ? h(CvText, { text: doc.markdown }) : h('div', { className: 'hx-cv-text hx-cv-paper' }, 'Reading the CV…'),
            doc?.pdfUrl
              ? h('iframe', { src: doc.pdfUrl, title: 'The CV as it prints' })
              : h('div', { className: 'hx-cv-none' }, doc ? 'No PDF for this one yet. The markdown is the CV.' : ' '))))
    }

    function YouView({ useCampaign, useTheme, useSessions, useWorkspaces, useSessionStatus, select }) {
      const data = useCampaign((s) => s)
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      const model = data.model
      const facts = model?.facts ?? []
      const guesses = facts.filter((f) => f.guess)
      const confirmed = facts.filter((f) => !f.guess)
      const gaps = model?.gaps ?? []
      const [cv, setCv] = React.useState(null)
      const documents = data.documents?.items ?? []
      const ask = (text) => { startTask(text); select(null) }
      return h(HxPage, { id: 'you', useTheme, useSessions, useWorkspaces, useSessionStatus, select },
        h('header', { className: 'hx-head' },
          h('h1', { className: 'hx-title' }, 'You'),
          h('p', { className: 'hx-sub' }, 'What Hax knows about you, and where each fact came from. It never says anything about you that isn’t here.')),
        h('div', { className: 'hx-you' },
          h('nav', { className: 'hx-toc', 'aria-label': 'On this page' },
            ['record', 'guesses', 'gaps', 'documents', 'theme'].map((id) => h('button', { key: id, type: 'button', onClick: () => { const el = document.getElementById(`hx-sect-${id}`); el?.scrollIntoView({ block: 'start', behavior: 'smooth' }) } },
              id === 'record' ? 'Your record' : id === 'guesses' ? 'Hax’s guesses' : id === 'gaps' ? 'Gaps' : id === 'documents' ? 'Documents' : 'How it looks'))),
          h('div', null,
            h('section', { className: 'hx-sect', id: 'hx-sect-record', 'aria-labelledby': 'hx-h-record' },
              h('div', { className: 'hx-sect-head' }, h('h2', { id: 'hx-h-record' }, 'Your record'), h('p', null, 'Facts you confirmed. Each one shows where it came from.')),
              facts.length ? h('div', { className: 'hx-facts' }, confirmed.map((f) => h('div', { className: 'hx-fact', key: f.path },
                h('span', { className: 'k' }, f.label), h('span', { className: 'v' }, f.value), h('span', { className: 's' }, f.source))))
                : h('p', { className: 'hx-muted' }, data.loading ? 'Reading your record…' : 'The record could not be read.')),
            h('section', { className: 'hx-sect', id: 'hx-sect-guesses', 'aria-labelledby': 'hx-h-guesses' },
              h('div', { className: 'hx-sect-head' }, h('h2', { id: 'hx-h-guesses' }, 'Hax’s guesses'), h('p', null, 'Not used anywhere until you say yes.')),
              guesses.length ? guesses.map((f) => h('div', { className: 'hx-guess', key: f.path },
                h('div', null, h('p', null, `${f.label}: ${f.value}`), h('p', { className: 's' }, f.source)),
                h('div', { className: 'hx-guess-acts' },
                  h('button', { type: 'button', className: 'hx-btn', onClick: () => ask(`Yes, that’s right: ${f.label} is ${f.value}.`) }, 'Yes'),
                  h('button', { type: 'button', className: 'hx-btn hx-quiet', onClick: () => ask(`That’s wrong: ${f.label} is not ${f.value}.`) }, 'No'))))
                : h('p', { className: 'hx-muted' }, 'No guesses waiting. Everything Hax says about you is confirmed.')),
            h('section', { className: 'hx-sect', id: 'hx-sect-gaps', 'aria-labelledby': 'hx-h-gaps' },
              h('div', { className: 'hx-sect-head' }, h('h2', { id: 'hx-h-gaps' }, 'Gaps'), h('p', null, 'What would open more roles, from your record.')),
              gaps.length ? gaps.slice(0, 8).map((g) => h('div', { className: 'hx-rule', key: g.id }, h('p', null, g.what), h('span', { className: 's' }, g.kind.replace(/_/g, ' ')))) : h('p', { className: 'hx-muted' }, 'No gaps recorded.')),
            h('section', { className: 'hx-sect', id: 'hx-sect-documents', 'aria-labelledby': 'hx-h-documents' },
              h('div', { className: 'hx-sect-head' }, h('h2', { id: 'hx-h-documents' }, 'Documents'), h('p', null, 'Hax writes them from your record. Open one beside the page it prints as.')),
              documents.length ? documents.map((d) => h('div', { className: 'hx-doc', key: d.name },
                h('div', null, h('b', null, d.label), h('span', null, d.pdf ? 'Markdown beside the PDF' : 'Markdown only')),
                h('button', { type: 'button', className: 'hx-btn', onClick: () => setCv(d.name) }, d.pdf ? 'Open beside the PDF' : 'Open the CV')))
                : h('p', { className: 'hx-muted' }, data.loading ? 'Reading your documents…' : 'No CVs found.')),
            h('section', { className: 'hx-sect', id: 'hx-sect-theme', 'aria-labelledby': 'hx-h-theme' },
              h('div', { className: 'hx-sect-head' }, h('h2', { id: 'hx-h-theme' }, 'How it looks'), h('p', null, 'Dark is easier at night. Light is easier outside.')),
              h('div', { className: 'hx-seg', role: 'radiogroup', 'aria-label': 'Appearance' },
                h('label', null, h('input', { type: 'radio', name: 'hx-theme', value: 'dark', checked: theme === 'dark', onChange: () => setTheme('dark') }), 'Dark'),
                h('label', null, h('input', { type: 'radio', name: 'hx-theme', value: 'light', checked: theme === 'light', onChange: () => setTheme('light') }), 'Light'))))),
        cv ? h(CvSheet, { name: cv, onClose: () => setCv(null) }) : null)
    }

    function PlanView({ useCampaign, useTheme, useSessions, useWorkspaces, useSessionStatus, select }) {
      const data = useCampaign((s) => s)
      const steps = (data.next?.steps ?? []).slice(0, 8)
      const roles = data.brief?.roles ?? {}
      const gaps = data.model?.gaps ?? []
      return h(HxPage, { id: 'plan', useTheme, useSessions, useWorkspaces, useSessionStatus, select },
        h('header', { className: 'hx-head' },
          h('h1', { className: 'hx-title' }, 'Plan'),
          h('p', { className: 'hx-sub' }, 'What is in front of you, and what Hax is doing about it.')),
        h('div', { className: 'hx-tracks' },
          h('div', { className: 'hx-track' }, h('span', { className: 'hx-label' }, 'In flight'), h('h3', null, `${(roles.replied ?? 0) + (roles.waiting ?? 0)} roles`), h('p', null, `${roles.replied ?? 0} need you, ${roles.waiting ?? 0} out, ${roles.to_send ?? 0} ready to send.`)),
          h('div', { className: 'hx-track' }, h('span', { className: 'hx-label' }, 'Saved for later'), h('h3', null, `${roles.saved ?? 0} saved`), h('p', null, `${roles.held ?? 0} in the bin. Hax keeps them out of Today until you take one out.`))),
        h('section', { className: 'hx-sect' },
          h('div', { className: 'hx-sect-head' }, h('h2', null, 'The next moves'), h('p', null, 'The steps `hj next` puts first, with their dates.')),
          steps.length ? h('div', { className: 'hx-facts' }, steps.map((s) => h('div', { className: 'hx-fact', key: s.app_id + s.step },
            h('span', { className: 'k' }, s.due ? when(s.due) : 'No date'),
            h('span', { className: 'v' }, roleName(s.app_id, data.roles?.roles)),
            h('span', { className: 's' }, shortStep(s.step)))))
            : h('p', { className: 'hx-muted' }, data.loading ? 'Reading your search…' : 'Nothing waiting.')),
        h('section', { className: 'hx-sect' },
          h('div', { className: 'hx-sect-head' }, h('h2', null, 'Gaps being filled'), h('p', null, 'What would open more roles, from your record.')),
          gaps.length ? h('div', { className: 'hx-gaps' }, gaps.slice(0, 6).map((g) => h('div', { className: 'hx-gap', key: g.id }, h('b', null, g.what), h('p', null, g.kind.replace(/_/g, ' ')))))
            : h('p', { className: 'hx-muted' }, 'No gaps recorded.')))
    }

    // ---- 017i slice 5: Watch, the trace design. The lanes keep the session-scoped task projection; the drawing is the
    // mockup's: one task opens to its steps, and each step carries what Hax did under it. ----

    function WatchPage({ useSessions, useSessionStatus, useWorkspaces, SessionProvider, renderSlot, retain, openChat, useTheme, select }) {
      const list = useSessions ? useSessions((s) => s) : null
      const statuses = useSessionStatus ? useSessionStatus((s) => s) : null
      const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null
      const cfg = config()
      const rows = chatRows({ list, workspaces, statuses, workspace: cfg.workspace })
      const ids = laneIds(rows)
      const sig = ids.join(',')
      const refs = React.useRef(new Map())
      const [, setTick] = React.useState(0)
      React.useEffect(() => {
        const m = refs.current
        let changed = false
        for (const id of ids) if (!m.has(id)) { m.set(id, retain(id)); changed = true }
        for (const [id, ref] of [...m]) if (!ids.includes(id)) { ref.release(); m.delete(id); changed = true }
        if (changed) setTick((t) => t + 1)
      }, [sig])
      React.useEffect(() => () => { for (const ref of refs.current.values()) ref.release(); refs.current.clear() }, [])
      const byId = new Map(rows.map((r) => [r.id, r]))
      const get = (id) => (typeof statuses?.get === 'function' ? statuses.get(id) : statuses?.[id])
      const running = rows.filter((r) => r.state === 'running').length
      const tasks = ids.map((id, i) => {
        const ref = refs.current.get(id)
        if (!ref || !SessionProvider) return null
        return h(SessionProvider, { key: id, session: ref },
          renderSlot('haxjobs.lane', { row: byId.get(id), status: get(id), index: i, openChat }))
      })
      return h(HxPage, { id: 'watch', useTheme, useSessions, useWorkspaces, useSessionStatus, select },
        h('header', { className: 'hx-head' },
          h('h1', { className: 'hx-title' }, 'What Hax did'),
          h('p', { className: 'hx-sub' }, ids.length
            ? `${running ? `${running} running, ` : ''}${ids.length} shown. Every task opens to its steps, and each step says what Hax did under it.`
            : 'Nothing is running. A task appears here when Hax starts one.')),
        ids.length ? h('div', { className: 'hx-tasks' }, tasks) : null)
    }

    function WatchTask({ useProjection, row, status, index, openChat }) {
      const task = taskOf(useProjection ? useProjection('haxjobs.task') : undefined)
      const steps = task?.steps ?? []
      const running = row?.state === 'running' || Boolean(task?.running)
      const title = task?.title || row?.title || 'Hax task'
      const [open, setOpen] = React.useState(running || index === 0)
      const word = running ? 'Now' : row?.state === 'waiting' ? 'Waiting on you' : row?.state === 'failed' ? 'Failed' : row?.ended ? 'Done' : 'Shown'
      const acts = (list) => (list ?? []).slice(-6).map((a, i) => h('span', { className: 'did', key: i }, `${a.verb} ${a.target}${a.failed ? ' (failed)' : ''}`))
      return h('details', { className: 'hx-task', open, onToggle: (e) => setOpen(e.currentTarget.open) },
        h('summary', null,
          h(Icon, { name: 'chev' }),
          h('b', null, title),
          h('span', { className: `w${running ? ' now' : ''}` }, word)),
        h('div', { className: 'hx-steps' },
          task?.before?.actions?.length ? h('div', { className: 'hx-step done', key: 'before' },
            h('span', { className: 'dot' }),
            h('span', null, h('span', null, 'Before the list'), acts(task.before.actions))) : null,
          steps.length ? steps.map((s, i) => {
            const live = s.status === 'in_progress'
            const state = s.status === 'completed' ? 'done' : live ? 'live' : s.status === 'failed' ? 'failed' : 'todo'
            return h('div', { className: `hx-step ${state}`, key: i },
              h('span', { className: 'dot' }),
              h('span', null,
                h('span', null, s.text),
                acts(s.actions),
                s.more ? h('span', { className: 'hx-step-w' }, `${s.more} earlier`) : null,
                live ? h('span', { className: 'hx-step-w' }, 'In progress') : state === 'todo' ? h('span', { className: 'hx-step-w' }, 'Next') : null))
          }) : h('div', { className: 'hx-step' }, h('span', { className: 'dot' }), h('span', null, running ? 'Hax has not listed its steps yet.' : 'No steps were listed.')),
          h('div', { className: 'hx-step', style: { borderTop: '0' } },
            h('span', null),
            h('button', { type: 'button', className: 'hx-link', onClick: () => openChat(row?.id) }, 'Open the chat'))))
    }

    // ---- 017b S5: Running, one lane per task ----

    const STATE_WORD = { running: 'running', waiting: 'waiting for you', failed: 'failed', done: 'done', stopped: 'stopped', idle: 'idle' }

    /** The projection's view; tolerant of a wrapper, since the hook's return shape is not part of a published contract. */
    function taskOf(raw) {
      if (raw && Array.isArray(raw.steps)) return raw
      const inner = raw?.view ?? raw?.value
      return inner && Array.isArray(inner.steps) ? inner : null
    }

    // A running step shows only its newest actions, so the rows below it do not move while Hax works (S6).
    const LIVE_ACTIONS = 6

    function Actions({ bucket, limit }) {
      const all = bucket?.actions ?? []
      const acts = limit && all.length > limit ? all.slice(-limit) : all
      const earlier = (bucket?.more ?? 0) + (all.length - acts.length)
      if (!acts.length && !earlier) return null
      return h('ul', { className: 'acts' },
        earlier ? h('li', { key: 'more' }, `${earlier} earlier`) : null,
        acts.map((a) => h('li', { key: a.id, className: a.failed ? 'bad' : undefined, title: a.source ? `${a.verb} ${a.target} (model ${a.source})` : `${a.verb} ${a.target}` }, h('b', null, a.verb), a.target)))
    }

    function LaneStep({ step, live, opened, toggle }) {
      const st = stepState(step, live)
      const open = opened ?? st.open
      const n = (step.actions?.length ?? 0) + (step.more ?? 0)
      return h('div', { className: `step ${st.state}` },
        h('button', { type: 'button', className: 'sh', 'aria-expanded': open, onClick: toggle },
          h('span', { className: 'mk', title: st.state }), h('span', null, step.text), n ? h('span', { className: 'n' }, String(n)) : null),
        open ? h(Actions, { bucket: step, limit: st.state === 'running' ? LIVE_ACTIONS : 0 }) : null)
    }

    /** A step not yet run, with remove and move controls (S6). */
    function EditStep({ text, at, last, edit }) {
      return h('div', { className: 'step todo' },
        h('div', { className: 'sh', style: { cursor: 'default' } },
          h('span', { className: 'mk' }), h('span', null, text),
          h('span', { className: 'ed' },
            h('button', { type: 'button', title: 'Move up', 'aria-label': `Move "${text}" up`, disabled: at === 0, onClick: () => edit({ kind: 'move', at, by: -1 }) }, '↑'),
            h('button', { type: 'button', title: 'Move down', 'aria-label': `Move "${text}" down`, disabled: last, onClick: () => edit({ kind: 'move', at, by: 1 }) }, '↓'),
            h('button', { type: 'button', title: 'Remove', 'aria-label': `Remove "${text}"`, onClick: () => edit({ kind: 'remove', at }) }, '×'))))
    }

    function AddStep({ edit }) {
      const [text, setText] = React.useState('')
      const add = () => { if (text.trim()) { edit({ kind: 'add', text }); setText('') } }
      return h('div', { className: 'addst' },
        h('input', { value: text, placeholder: 'Add a step', 'aria-label': 'Add a step', onChange: (e) => setText(e.target.value), onKeyDown: (e) => { e.stopPropagation(); if (e.key === 'Enter') add() } }))
    }

    /** One lane: a task's steps from the haxjobs.task projection, in the session the page put it in. */
    function Lane({ useProjection, useProposals, inputActions, propose: setProposal, sessionId, row, status, focused, folded, index, onFocus, openChat }) {
      const task = taskOf(useProjection ? useProjection('haxjobs.task') : undefined)
      const proposal = useProposals ? useProposals((all) => all[sessionId]) : undefined
      // A proposal clears once Hax's own list matches it (S6).
      React.useEffect(() => {
        if (proposal && task && proposalMatches(task.steps, proposal.list)) setProposal(sessionId, null)
      }, [task?.steps, proposal])
      const [opened, setOpened] = React.useState({})
      const state = taskState(task, status)
      const live = { running: state === 'running', waiting: state === 'waiting', ended: task?.ended ?? null }
      const title = (task?.title || row?.title || 'Untitled').trim()
      const steps = task?.steps ?? []
      const atWork = steps.find((s) => s.status === 'in_progress')
      const last = (atWork ?? (steps.length ? null : task?.before))?.actions?.at?.(-1)
      const cls = ['lane', focused ? 'focus' : '', folded ? 'folded' : '', state === 'waiting' ? 'wait' : ''].filter(Boolean).join(' ')
      const flip = (i, base) => setOpened({ ...opened, [i]: !(opened[i] ?? base) })
      // S6: the focused lane's steps not yet run can be changed, and a proposal stays shown until it clears.
      const editable = Boolean(focused && setProposal && task && (pendingOf(steps).length || proposal))
      const open = proposal ? openPart(steps, proposal.list) : pendingOf(steps)
      const edit = (e) => setProposal(sessionId, editSteps(open, e))
      const send = () => {
        if (!proposal) return
        const text = steerText(steps, open)
        openChat(sessionId)
        // The chat's composer belongs to this session; set the draft now and once more after the chat has mounted.
        const put = () => { try { inputActions?.setDraft(text) } catch (error) { console.warn('haxjobs-shell: could not put the steer in the composer', error) } }
        put()
        setTimeout(put, 400)
        setProposal(sessionId, open, true)
      }
      return h('section', { className: cls, 'data-lane': sessionId, 'aria-label': title, onMouseDown: onFocus },
        h('div', { className: 'lh', onDoubleClick: () => openChat(sessionId) },
          h('span', { className: 'num' }, String(index + 1)),
          h('span', { className: `st ${state}`, title: STATE_WORD[state] }),
          h('div', { style: { minWidth: 0 } },
            h('div', { className: 't' }, title),
            h('div', { className: 'it' }, [task?.item ? humanise(task.item.replace(/^contact:/, '')) : null, STATE_WORD[state]].filter(Boolean).join(' · '))),
          h('button', { type: 'button', className: 'open', title: 'Open the chat (Enter)', onClick: (e) => { e.stopPropagation(); openChat(sessionId) } }, 'Open chat')),
        folded ? null : [
          state === 'running' && last ? h('div', { className: 'now', key: 'now' }, h('b', null, 'now '), `${last.verb} ${last.target}`) : null,
          h('div', { className: 'steps', key: 'steps' },
            !task ? h('div', { className: 'quiet' }, 'Reading the task...')
              : !steps.length
                ? [h('div', { className: 'quiet', key: 'q' }, state === 'running' ? 'Hax has not listed its steps yet.' : 'No steps were listed.'), h(Actions, { key: 'b', bucket: task.before })]
                : [
                  task.before?.actions?.length ? h(LaneStep, { key: 'before', step: { text: 'Before the list', status: 'completed', ...task.before }, live, opened: opened.before, toggle: () => flip('before', false) }) : null,
                  ...steps.map((s, i) => (editable && s.status === 'pending' ? null : h(LaneStep, { key: i, step: s, live, opened: opened[i], toggle: () => flip(i, stepState(s, live).open) }))),
                  editable ? h(Steer, { key: 'steer', list: open, proposal, edit, send, discard: () => setProposal(sessionId, null) }) : null,
                ]),
        ])
    }

    /** The steps not yet run, editable in the focused lane; a change is a proposal, shown dashed until Hax takes it up. */
    function Steer({ list, proposal, edit, send, discard }) {
      const rows = list.map((t, i) => h(EditStep, { key: `${i}:${t}`, text: t, at: i, last: i === list.length - 1, edit }))
      const add = proposal?.sent ? null : h(AddStep, { key: 'add', edit })
      if (!proposal) return [...rows, add]
      return h('div', { className: 'prop' },
        h('div', { className: 'ph' },
          proposal.sent ? 'Your change, sent' : 'Your change, not sent yet',
          proposal.sent
            ? h('span', { className: 'sent' }, 'waiting for Hax to update its list')
            : h('button', { type: 'button', className: 'go', 'aria-label': 'Send to Hax', title: 'Puts the change in the chat as a draft; you press Steer or Send', onClick: send }, 'Send to Hax'),
          h('button', { type: 'button', onClick: discard }, 'Discard')),
        rows, add)
    }

    /** The Running page: retains each lane's session while it is shown, and renders a lane in it. */
    function RunningPage({ useSessions, useSessionStatus, useWorkspaces, SessionProvider, renderSlot, retain, openChat }) {
      const list = useSessions ? useSessions((s) => s) : null
      const statuses = useSessionStatus ? useSessionStatus((s) => s) : null
      const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null
      const cfg = config()
      const rows = chatRows({ list, workspaces, statuses, workspace: cfg.workspace })
      const ids = laneIds(rows)
      const sig = ids.join(',')
      const refs = React.useRef(new Map())
      const [, setTick] = React.useState(0)
      const [focus, setFocus] = React.useState(0)
      const [folded, setFolded] = React.useState({})
      React.useEffect(() => {
        const m = refs.current
        let changed = false
        for (const id of ids) if (!m.has(id)) { m.set(id, retain(id)); changed = true }
        for (const [id, ref] of [...m]) if (!ids.includes(id)) { ref.release(); m.delete(id); changed = true }
        if (changed) setTick((t) => t + 1)
      }, [sig])
      React.useEffect(() => () => { for (const ref of refs.current.values()) ref.release(); refs.current.clear() }, [])
      React.useEffect(() => { if (typeof document !== 'undefined') document.title = `Running · ${cfg.appName}` }, [])
      const at = Math.min(focus, Math.max(ids.length - 1, 0))
      const byId = new Map(rows.map((r) => [r.id, r]))
      const get = (id) => (typeof statuses?.get === 'function' ? statuses.get(id) : statuses?.[id])
      const onKey = (e) => {
        if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? '') || e.target?.isContentEditable) return
        if (!ids.length) return
        if (e.key === ']') setFocus((at + 1) % ids.length)
        else if (e.key === '[') setFocus((at - 1 + ids.length) % ids.length)
        else if (/^[1-6]$/.test(e.key) && Number(e.key) <= ids.length) setFocus(Number(e.key) - 1)
        else if (e.key === 'o') setFolded({ ...folded, [ids[at]]: !folded[ids[at]] })
        else if (e.key === 'Enter') openChat(ids[at])
        else return
        e.preventDefault()
      }
      const running = rows.filter((r) => r.state === 'running').length
      const lanes = ids.map((id, i) => {
        const ref = refs.current.get(id)
        if (!ref || !SessionProvider) return null
        return h(SessionProvider, { key: id, session: ref },
          renderSlot('haxjobs.lane', { row: byId.get(id), status: get(id), index: i, focused: i === at, folded: Boolean(folded[id]), onFocus: () => setFocus(i), openChat }))
      })
      return h('div', { className: 'hxa', 'data-haxjobs': 'page-running' },
        h(Style),
        h('div', { className: 'top' },
          h('h1', null, 'Running'),
          h('span', { className: 'sub' }, ids.length ? `${running} running, ${ids.length} shown` : ''),
          ids.length ? h('span', { className: 'keys' }, h('kbd', null, '['), h('kbd', null, ']'), ' lane', h('kbd', null, 'o'), ' fold', h('kbd', null, 'Enter'), ' chat') : null),
        ids.length
          ? h('div', { className: 'lanes', tabIndex: 0, onKeyDown: onKey }, lanes)
          : h('div', { className: 'list' }, h('div', { className: 'empty' }, 'Nothing running. Start one with New task, or Ask Hax on any item.')))
    }

    // ---- Plan 017j: the conversation is the app's own ----
    //
    // DSH keeps the plumbing (log, assembly, streaming, approvals); the app draws what the person reads, through DSH's
    // own seats: `tool.call.toolview` (one row per hj tool, by wire name), `conversation.chat.markdown.fence` (a live object
    // per fence language), `conversation.chat.turnTail` (the receipt under a turn), and the empty chat's mark and frame.

    /** The hj tools, in the person's words. read: true when the call changes nothing. say(args) is the line. */
    const role$ = (a) => (a?.app_id ? roleLabel(a.app_id) : '')
    const HJ_WORDS = {
      brief: { read: true, say: () => 'Read the brief' },
      next: { read: true, say: () => 'Checked what is due next' },
      today: { read: true, say: () => 'Gathered what needs you today' },
      timeline_status: { read: true, say: () => 'Read where each role stands' },
      timeline_check: { read: true, say: () => 'Checked the timeline is sound' },
      timeline_add: { say: (a) => joinBits(`Wrote to your timeline: ${eventWords(a?.event, a?.kind)}`, role$(a)) },
      posting_save: { say: (a) => joinBits('Saved the advert', role$(a)) },
      posting_gates: { read: true, say: (a) => joinBits('Checked right to work and residence', role$(a)) },
      profile_gate: { read: true, say: (a) => joinBits('Checked hours, pay and contract', role$(a)) },
      profile_route: { read: true, say: (a) => joinBits('Matched the role to one of your profiles', role$(a)) },
      profile_list: { read: true, say: () => 'Read your employment profiles' },
      draft_read: { read: true, say: (a) => joinBits('Read the draft', a?.company ?? a?.id ?? '') },
      draft_commit: { say: (a) => joinBits('Committed the draft', a?.company ?? a?.id ?? '') },
      draft_write: { say: (a) => joinBits('Wrote the draft', a?.company ?? a?.id ?? '') },
      draft_plan: { say: (a) => joinBits('Drafted the plan', a?.company ?? '') },
      draft_company: { say: (a) => joinBits('Drafted the company brief', a?.company ?? a?.name ?? '') },
      assess_status: { read: true, say: (a) => joinBits('Checked where the assessment stands', role$(a)) },
      assess_form: { say: (a) => joinBits('Saved the application form', role$(a)) },
      assess_source: { say: (a) => joinBits('Saved a source for the assessment', role$(a)) },
      assess_facts: { say: (a) => joinBits('Wrote what the advert says', role$(a)) },
      assess_second: { say: (a) => joinBits('Recorded the second reading', role$(a)) },
      assess_legitimacy: { say: (a) => joinBits('Checked the advert is genuine', role$(a)) },
      assess_class: { say: (a) => joinBits('Classed the role', role$(a)) },
      assess_gates: { say: (a) => joinBits('Checked the gates', role$(a)) },
      assess_evidence: { say: (a) => joinBits('Matched your evidence', role$(a)) },
      assess_score: { say: (a) => joinBits('Scored the role', role$(a)) },
      assess_against: { say: (a) => joinBits('Compared the role with your record', role$(a)) },
      assess_review: { say: (a) => joinBits('Wrote the review', role$(a)) },
      assess_commit: { say: (a) => joinBits('Committed the verdict', role$(a)) },
      assess_override: { say: (a) => joinBits('Recorded your override', role$(a)) },
      source_check: { read: true, say: (a) => joinBits('Checked the agency', a?.host ?? a?.name ?? '') },
      source_posting: { read: true, say: (a) => joinBits('Traced the advert to the employer', role$(a)) },
      agency: { read: true, say: (a) => joinBits('Looked up the agency', a?.name ?? '') },
      answer: { read: true, say: (a) => joinBits('Looked up how to answer', a?.question ?? '') },
      bank_add: { say: () => 'Added an answer to your bank' },
      bank_set: { say: (a) => joinBits('Changed an answer in your bank', a?.id ?? a?.key ?? '') },
      bank_seen: { say: () => 'Noted how a form question was answered' },
      model_get: { read: true, say: (a) => joinBits('Read your record', pathWords(a?.path)) },
      model_find: { read: true, say: (a) => joinBits('Searched your record', a?.query ?? a?.theme ?? '') },
      model_set: { say: (a) => joinBits('Changed your record', pathWords(a?.path)) },
      model_add: { say: (a) => joinBits('Added to your record', pathWords(a?.path)) },
      model_check: { read: true, say: () => 'Checked the model is sound' },
      model_audit: { read: true, say: () => 'Audited the model blocks' },
      model_status: { read: true, say: () => 'Read the model at a glance' },
      model_names: { read: true, say: () => 'Read the model names' },
      model_names_write: { say: () => 'Wrote the model name registry' },
      model_rename: { say: (a) => joinBits('Renamed a model object', a?.to ?? '') },
      model_merge: { say: (a) => joinBits('Merged two model objects', a?.into ?? '') },
      model_migrate: { say: () => 'Brought the model to the current schema' },
      model_lease: { say: (a) => `Model lease ${a?.action ?? 'status'}` },
      modelling_show: { read: true, say: () => 'Read the modelling plan' },
      modelling_set: { say: (a) => joinBits('Wrote the modelling plan', a?.plan?.headline ?? '') },
      modelling_agree: { say: () => 'Recorded your agreement to the modelling plan' },
      modelling_check: { read: true, say: () => 'Checked the modelling plan' },
      modelling_plan: { read: true, say: () => 'Proposed a modelling plan' },
      modelling_merge: { read: true, say: () => 'Merged the voices' },
      modelling_due: { read: true, say: () => 'Checked whether the modelling plan needs work' },
      cv_edit: { say: (a) => joinBits('Edited a CV', a?.name ?? '') },
      pack: { say: (a) => joinBits('Packed the application', role$(a)) },
      pack_cv: { say: (a) => joinBits('Assembled the CV', role$(a)) },
      pack_reword: { say: (a) => joinBits('Reworded CV lines', role$(a)) },
      pack_commit: { say: (a) => joinBits('Staged the application', role$(a)) },
      lint: { read: true, say: () => 'Checked the wording against your rules' },
      fill_record: { say: (a) => joinBits('Recorded the form as filled', role$(a)) },
      refill_plan: { read: true, say: (a) => joinBits('Planned a refill', role$(a)) },
      hold_set: { say: (a) => joinBits('Binned', role$(a) || a?.contact_id || '') },
      hold_lift: { say: (a) => joinBits('Taken out of the bin', role$(a) || a?.contact_id || '') },
      hold_list: { read: true, say: () => 'Looked in the bin' },
      save_role: { say: (a) => joinBits('Kept for later', role$(a)) },
      unsave_role: { say: (a) => joinBits('Took off the later list', role$(a)) },
      saved_list: { read: true, say: () => 'Listed the roles kept for later' },
      contact_add: { say: (a) => joinBits('Added a person to your book', a?.name ?? a?.contact_id ?? '') },
      contact_stage: { say: (a) => joinBits('Logged a message to', a?.contact_id ?? '') },
      contact_due: { read: true, say: () => 'Checked who is due a follow-up' },
      contact_show: { read: true, say: () => 'Read your people book' },
      contact_route: { read: true, say: () => 'Worked out how to reach someone' },
      mail_live: { read: true, say: () => 'Read the apply inbox' },
      mail_propose: { read: true, say: () => 'Sorted the new mail' },
      mail_review: { read: true, say: () => 'Reviewed the mail decisions' },
      mail_decide: { say: () => 'Decided what a mail means' },
      mail_apply: { say: () => 'Wrote the mail into your search' },
      handoff: { say: () => 'Wrote the handoff for next time' },
      log_entry: { say: (a) => joinBits('Wrote the work log', a?.title ?? '') },
      document_add: { say: (a) => joinBits('Kept the document', a?.what ?? a?.file ?? '') },
      document_text: { read: true, say: (a) => joinBits('Read the document', a?.name ?? '') },
      document_list: { read: true, say: () => 'Listed the documents' },
      onboard_notes: { read: true, say: () => 'Read the notes to ask later' },
      onboard_set: { say: (a) => joinBits('Moved the first session on', a?.state ?? '') },
      onboard_positioning: { say: () => 'Wrote what you are going for' },
      onboard_finish: { say: () => 'Finished the first session' },
      profile_add: { say: (a) => joinBits('Kept a kind of work', a?.id ?? '') },
      profile_cut: { say: (a) => joinBits('Cut a kind of work', a?.id ?? '') },
      profile_gates: { say: () => 'Set the hours and pay line' },
      onboard_ask: { say: (a) => joinBits('Recorded a question', a?.about ?? '') },
      onboard_gaps: { read: true, say: (a) => joinBits('Read the open gaps', a?.theme ?? '') },
      onboard_view: { read: true, say: () => 'Read the first session' },
      onboard_note: { say: (a) => joinBits('Noted something to ask later', a?.kind ?? '') },
      site_find: { read: true, say: (a) => joinBits('Looked up a site', a?.host ?? a?.platform ?? '') },
      site_set: { say: (a) => joinBits('Updated a site record', a?.host ?? a?.site ?? '') },
      review_record: { say: () => 'Recorded a fresh-eyes review' },
      review_check: { read: true, say: () => 'Checked the review is current' },
      surface_check: { read: true, say: (a) => joinBits('Checked a public profile', a?.surface ?? '') },
      surface_due: { read: true, say: () => 'Checked what is due on your profiles' },
      map_where: { read: true, say: () => 'Looked up where something lives' },
      map_check: { read: true, say: () => 'Checked the repo map' },
      scripts: { read: true, say: () => 'Listed the scripts' },
      // 017k: an operation, said the way its button is.
      op_list: { read: true, say: () => 'Looked up what you can ask for' },
      op_run: { say: (a) => joinBits(OP_WORDS[a?.name] ?? (a?.name ? String(a.name).replace(/_/g, ' ') : 'Ran an operation'), role$(a)) },
    }
    const OP_WORDS = { not_for_me: 'Put aside', bring_back: 'Brought back', later: 'Kept for later', not_later: 'Took off the later list', prepare_interview: 'Took up the interview prep', prepare_role: 'Started preparing the role' }
    const HJ_TOOLS = Object.keys(HJ_WORDS)

    function joinBits(head, tail) { return tail ? `${head}: ${tail}` : head }
    /** A model path as words: "preference/location" reads "location". */
    function pathWords(path) {
      const p = String(path ?? '')
      if (!p) return ''
      const last = p.split('/').filter(Boolean).at(-1) ?? p
      return last.replace(/\..*$/, '').replace(/[-_]/g, ' ')
    }
    /** An app_id as the role's real name when the search knows it, else its id in words. */
    function roleLabel(appId) {
      const roles = campaign.getSnapshot()?.roles?.roles
      return roleName(appId, roles)
    }
    const RESPONSE_WORDS = { acknowledged: 'they acknowledged it', interview: 'an interview invitation', intro_call: 'an intro call', screen: 'an intro call',
      task: 'a task to do', rejection: 'turned down', offer: 'an offer', no_response: 'no response', reply: 'a reply' }
    /** A timeline event in words. */
    function eventWords(event, kind) {
      switch (event) {
        case 'role/scored': return 'scored'
        case 'role/traced': return "checked on the employer's site"
        case 'application/staged': return 'packed'
        case 'application/submitted': return 'sent'
        case 'response/received': return RESPONSE_WORDS[kind] ?? 'a response'
        case 'interview/scheduled': return 'interview booked'
        case 'outcome/recorded': return kind ? `closed, ${kind}` : 'closed'
        case 'hold/set': return 'put aside'
        case 'hold/lifted': return 'back in play'
        case 'role/saved': return 'kept for later'
        case 'role/unsaved': return 'off the later list'
        case 'strategy/observed': return 'a note'
        case 'outreach/sent': return 'a message sent'
        case 'lead/received': return 'a lead came in'
        case 'contact/found': return 'a person found'
        case 'timeline/corrected': return 'a correction'
        default: return String(event ?? 'an entry').replace(/[/_]/g, ' ')
      }
    }
    /** The line a tool row shows, from the wire name and its arguments. */
    function hjSay(wireName, args) {
      const bare = String(wireName ?? '').split('__').at(-1)
      const w = HJ_WORDS[bare]
      if (!w) return { say: bare.replace(/_/g, ' '), write: false }
      let text = ''
      try { text = w.say(args ?? {}) } catch { text = bare.replace(/_/g, ' ') }
      return { say: text, write: !w.read }
    }
    function parseArgsRaw(raw) {
      if (raw && typeof raw === 'object') return raw
      try { return JSON.parse(String(raw ?? '')) } catch { return {} }
    }
    /** A tool block's result as text: content blocks, a string, or nothing. */
    function blockText(block) {
      const pick = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter((x) => x?.type === 'text').map((x) => x.text).join('\n') : '')
      return pick(block?.content) || pick(block?.result?.content) || pick(block?.output) || pick(block?.result) || ''
    }
    /** The state of a tool block: running, ok, error or stopped. */
    function blockState(block, phase) {
      if (phase === 'preparing' || !block || !('kind' in block)) return 'running'
      if (block.error?.code === 'interrupted') return 'stopped'
      return block.isError ? 'error' : 'ok'
    }

    // B5: a running tool row counts its seconds, and a finished one keeps how long it took. Kept by call id, not in
    // component state, so a remount while it runs does not restart the count.
    const TOOL_STARTED = new Map()
    const TOOL_TOOK = new Map()

    function HjToolRow(props) {
      const { phase, block, inspect, useTheme, callId } = props
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      const [open, setOpen] = React.useState(false)
      const settled = block && 'kind' in block
      const name = settled ? (block.call?.name ?? block.name) : block?.name
      const args = parseArgsRaw(settled ? block.call?.argsRaw : block?.argsRaw)
      const { say, write } = hjSay(name, args)
      const state = blockState(block, phase)
      const out = settled ? blockText(block) : ''
      const running = state === 'running'
      const [tick, setTick] = React.useState(0)
      React.useEffect(() => {
        if (!running) return undefined
        const t = setInterval(() => setTick((n) => n + 1), 1000)
        return () => clearInterval(t)
      }, [running])
      if (running && callId && !TOOL_STARTED.has(callId)) TOOL_STARTED.set(callId, Date.now())
      let took = null
      if (!running && callId) {
        if (!TOOL_TOOK.has(callId) && TOOL_STARTED.has(callId)) TOOL_TOOK.set(callId, Math.max(0, Math.round((Date.now() - TOOL_STARTED.get(callId)) / 1000)))
        took = TOOL_TOOK.get(callId) ?? null
      }
      const secs = running && callId && TOOL_STARTED.has(callId) ? Math.max(0, Math.round((Date.now() - TOOL_STARTED.get(callId)) / 1000)) : null
      const failed = state === 'error' ? (out.split('\n').find((l) => l.trim()) ?? 'no reason given') : ''
      const status = running ? 'working' : state === 'error' ? `failed: ${failed.length > 70 ? `${failed.slice(0, 68)}…` : failed}` : state === 'stopped' ? 'stopped' : ''
      const shown = Object.entries(args).filter(([k, v]) => k !== 'dry_run' && v !== undefined && v !== null && v !== '').slice(0, 8)
      return h('div', { className: 'hx-theme hj-tool', 'data-theme': theme, 'data-state': state, 'data-write': write ? '' : undefined },
        h('button', { type: 'button', className: 'hj-tool-row', 'aria-expanded': open, onClick: () => setOpen(!open) },
          h('span', { className: 'hj-dot', 'aria-hidden': 'true' }),
          h('span', { className: 'hj-say' }, say),
          args.dry_run ? h('span', { className: 'hj-tag' }, 'rehearsal') : null,
          secs !== null ? h('span', { className: 'hj-took', 'aria-label': `${secs} seconds` }, `${secs}s`) : took !== null && took > 0 ? h('span', { className: 'hj-took' }, `${took}s`) : null,
          status ? h('span', { className: 'hj-state' }, status) : null),
        open ? h('div', { className: 'hj-detail' },
          shown.length ? h('dl', null, shown.flatMap(([k, v]) => [h('dt', { key: `k${k}` }, k.replace(/_/g, ' ')), h('dd', { key: `v${k}` }, typeof v === 'string' ? v : JSON.stringify(v))])) : null,
          out ? h('pre', null, out.length > 4000 ? `${out.slice(0, 4000)}…` : out) : null,
          typeof inspect === 'function' ? h('button', { type: 'button', className: 'hx-link', onClick: () => inspect() }, 'Open the full trace') : null) : null)
    }

    /** The steps of one task, shared by the live tool row and the folded line under the turn. */
    function TaskSteps({ view }) {
      return h('ol', { className: 'hj-task-steps' }, view.steps.map((st, i) => h('li', { key: i, className: `hj-task-step is-${st.status}` },
        h('span', { className: 'hj-step-dot', 'aria-hidden': 'true' }, st.status === 'completed' ? '✓' : null),
        h('span', { className: 'hj-step-text' }, st.text),
        st.status === 'failed' ? h('span', { className: 'hj-step-failed' }, 'failed') : null)))
    }

    /** B5: the live strip above the composer. DSH folds a running turn's process rows, so the one always-visible
     *  seat is the composer dock: the current step and the count, opening to the whole checklist. */
    function TaskDock({ useProjection }) {
      const task = useProjection ? useProjection('haxjobs.task') : undefined
      const view = taskView(task, task?.turn)
      const [open, setOpen] = React.useState(false)
      if (!view || !task?.running) return null
      const now = view.steps.find((s) => s.status === 'in_progress') ?? view.steps.find((s) => s.status === 'pending')
      return h('div', { className: 'hx-theme hj-task-dock' },
        h('button', { type: 'button', className: 'hj-task-pill', 'aria-expanded': open, onClick: () => setOpen(!open) },
          h('span', { className: 'hj-task-dot', 'aria-hidden': 'true' }),
          h('span', { className: 'hj-task-who' }, 'Hax is on it'),
          now ? h('span', { className: 'hj-task-now' }, now.text) : null,
          h('span', { className: 'hj-task-count' }, `${view.done} of ${view.total}`)),
        open ? h('div', { className: 'hj-task-panel' }, h(TaskSteps, { view })) : null)
    }

    /** The todo_write row while Hax works: the live checklist, where the work is, instead of a one-line call. */
    function TodoToolRow(props) {
      const task = props.useProjection ? props.useProjection('haxjobs.task') : undefined
      const view = taskView(task, task?.turn)
      if (!view || !view.steps.length) return h(HjToolRow, props)
      return h('div', { className: 'hx-theme hj-task', role: 'status', 'aria-live': 'polite' },
        h('div', { className: 'hj-task-head' },
          h('span', { className: 'hj-task-label' }, view.running ? 'Hax is on it' : 'Hax’s steps'),
          h('span', { className: 'hj-task-count' }, `${view.done} of ${view.total}`)),
        h(TaskSteps, { view }))
    }

    /** B5: the checklist for one turn, from Hax's own to-do list; nothing for any other turn. */
    function taskView(task, turnNo) {
      if (!task || !Array.isArray(task.steps) || !task.steps.length) return null
      if (Number(task.turn ?? 0) !== Number(turnNo)) return null
      const steps = task.steps.map((s) => ({ text: String(s.text ?? ''), status: s.status === 'failed' ? 'failed' : s.status === 'completed' ? 'completed' : s.status === 'in_progress' ? 'in_progress' : 'pending' }))
      return { running: Boolean(task.running), done: steps.filter((s) => s.status === 'completed').length, total: steps.length, steps }
    }

    /** The live checklist under Hax's turn: the current step turns, later ones dim, the rest tick; it folds when done. */
    function TaskChecklist({ turn, useProjection }) {
      const task = useProjection ? useProjection('haxjobs.task') : undefined
      const n = turn && typeof turn === 'object' ? turn.turn : turn
      const view = taskView(task, n)
      const [open, setOpen] = React.useState(false)
      if (!view) return null
      const steps = h(TaskSteps, { view })
      if (!view.running) {
        return h('div', { className: 'hx-theme hj-task is-settled', 'data-theme': 'dark' },
          h('button', { type: 'button', className: 'hj-task-fold', 'aria-expanded': open, onClick: () => setOpen(!open) },
            h('span', { className: 'hj-step-dot is-completed', 'aria-hidden': 'true' }, '✓'),
            h('span', null, `Did ${view.done} ${view.done === 1 ? 'step' : 'steps'}`),
            h('span', { className: 'hj-chev', 'aria-hidden': 'true' }, '›')),
          open ? steps : null)
      }
      return h('div', { className: 'hx-theme hj-task', 'data-theme': 'dark', role: 'status', 'aria-live': 'polite' },
        h('div', { className: 'hj-task-head' },
          h('span', { className: 'hj-task-label' }, 'Hax is on it'),
          h('span', { className: 'hj-task-count' }, `${view.done} of ${view.total}`)),
        steps)
    }

    shape.taskView = taskView

    /** The receipt's lines for one turn, in words, writes that touch the same thing folded into one. */
    function receiptLines(writes) {
      const out = []
      const seen = new Set()
      for (const w of Array.isArray(writes) ? writes : []) {
        const { say } = hjSay(w?.tool, w?.args)
        const key = say
        if (seen.has(key)) continue
        seen.add(key)
        out.push({ say, app_id: typeof w?.args?.app_id === 'string' ? w.args.app_id : null })
      }
      return out
    }

    function Receipt({ turn, useProjection, useTheme }) {
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      const view = useProjection ? useProjection('haxjobs.receipt') : undefined
      const [dossier, setDossier] = React.useState(null)
      // The tail's owner passes the turn's location: an object whose `turn` is the number the log's turn/start carries.
      const n = turn && typeof turn === 'object' ? turn.turn : turn
      const lines = receiptLines(view?.turns?.[String(n)])
      if (!lines.length) return null
      return h('div', { className: 'hx-theme hj-receipt', 'data-theme': theme, role: 'note', 'aria-label': 'What Hax changed in your search' },
        h('span', { className: 'hx-label' }, 'Changed in your search'),
        h('ul', null, lines.map((l, i) => h('li', { key: i },
          h('span', null, l.say),
          l.app_id && isRoleId(l.app_id) ? h('button', { type: 'button', className: 'hx-link', onClick: () => setDossier(l.app_id) }, 'Dossier') : null))),
        dossier ? h(DossierSheet, { id: dossier, title: roleLabel(dossier), onClose: () => setDossier(null) }) : null)
    }

    /** Where a role stands, from its story: the last event that says something, in words, with its day. */
    function standsLine(story) {
      const list = (Array.isArray(story) ? story : []).filter((e) => e.event !== 'strategy/observed' && e.event !== 'timeline/corrected')
      const last = list.at(-1)
      if (!last) return null
      const day = last.ts ? new Date(last.ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''
      let words = eventWords(last.event, last.kind)
      if (last.event === 'role/scored' && last.verdict) words = `scored ${String(last.verdict).toLowerCase()}${last.score != null ? `, ${last.score}` : ''}`
      if (last.event === 'interview/scheduled' && last.date) words = `interview booked for ${new Date(last.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`
      return { words: words[0].toUpperCase() + words.slice(1), day, event: last.event }
    }

    function RoleObject({ id, useCampaign }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const [info, setInfo] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [dossier, setDossier] = React.useState(false)
      React.useEffect(() => {
        let live = true
        globalThis.fetch(`/haxjobs/read?q=role&app=${encodeURIComponent(id)}`, { headers: { accept: 'application/json' } })
          .then((r) => r.json()).then((b) => { if (live) { if (b.ok) setInfo(b.data); else setError(b.error ?? 'could not read the role') } })
          .catch((e) => { if (live) setError(String(e?.message ?? e)) })
        return () => { live = false }
      }, [id])
      const known = data?.roles?.roles?.[id]
      const company = info?.company ?? known?.company ?? null
      const title = info?.role ?? known?.role ?? roleTitle(id)
      const stands = standsLine(info?.story)
      const step = (data?.next?.steps ?? []).find((s) => s.app_id === id)
      const url = info?.url ?? known?.url ?? null
      const papers = info?.papers?.length ?? 0
      return h('article', { className: 'hj-role', 'data-app': id, 'aria-label': company ? `${company}, ${title}` : title },
        h('header', null,
          company ? h('span', { className: 'hx-label' }, company) : null,
          h('h4', { className: 'hj-role-title' }, title)),
        error ? h('p', { className: 'hx-faint' }, `Could not read this role: ${error}`) : null,
        !info && !error ? h('p', { className: 'hx-faint' }, 'Reading where it stands…') : null,
        stands ? h('p', { className: 'hj-stands' }, h('span', { className: 'hj-stands-dot', 'data-event': stands.event }), stands.words, stands.day ? h('span', { className: 'hx-faint' }, ` · ${stands.day}`) : null) : null,
        step ? h('p', { className: 'hj-next' }, h('span', { className: 'hx-label' }, step.due ? 'Next, due' : 'Next'), ' ', humanStep(step.step)) : null,
        h('div', { className: 'hj-actions' },
          h('button', { type: 'button', className: 'hx-btn', onClick: () => setDossier(true), disabled: !info }, papers ? `Open the dossier (${papers})` : 'Open the dossier'),
          url ? h('a', { className: 'hx-link', href: url, target: '_blank', rel: 'noopener noreferrer' }, 'The advert') : null),
        dossier ? h(DossierSheet, { id, title: company ? `${company}, ${title}` : title, onClose: () => setDossier(false) }) : null)
    }

    /** An inline SVG from the repo's brand folder (sent by the host half), or nothing. */
    function BrandSvg({ svg, className, label, style }) {
      if (!svg) return null
      return h('span', { className, style, role: label ? 'img' : undefined, 'aria-label': label, 'aria-hidden': label ? undefined : 'true', dangerouslySetInnerHTML: { __html: svg } })
    }
    // Plan 029 Part D: the empty chat carries Hax's own mark, the same one as the sidebar and Appearance, so the eye is
    // the app's signature and not a logo box.
    function HeroMark({ size = 44, useCampaign }) {
      const data = useCampaign ? useCampaign((s) => s) : null
      const open = openCount(data?.today)
      return h('span', { className: 'hx-hero-head' },
        h('span', { style: { display: 'inline-flex', flex: 'none' } }, h(HaxMark, { size, state: open > 0 ? 'needs' : 'idle' })),
        h('span', { className: 'hx-hero-title' }, 'What should Hax do next?'))
    }

    const TASK_CSS = `
/* B5: the live task strip in the composer dock */
.hx-theme.hj-task-dock{font-family:var(--dsw-font-family,inherit);display:flex;flex-direction:column;gap:6px;width:min(100%,680px);margin:0 auto 6px}
.hj-task-pill{display:flex;align-items:center;gap:9px;border:1px solid var(--line);background:var(--raised);border-radius:999px;padding:6px 12px;color:var(--ink-2);font-size:12.5px;text-align:left;min-width:0}
.hj-task-pill:hover{color:var(--ink)}
.hj-task-dot{width:7px;height:7px;border-radius:50%;background:var(--brass);flex:none;animation:hx-breathe 1.6s ease-in-out infinite}
.hj-task-who{font-weight:500;color:var(--ink);flex:none}
.hj-task-now{color:var(--faint);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hj-task-count{margin-left:auto;color:var(--faint);font-variant-numeric:tabular-nums;flex:none}
.hj-task-panel{border:1px solid var(--line);background:var(--raised);border-radius:10px;padding:9px 12px}
@media (prefers-reduced-motion:reduce){.hj-task-dot{animation:none}}

/* B5: Hax's to-do list as a live checklist */
.hx-theme.hj-task{font-family:var(--dsw-font-family,inherit);margin:10px 0 4px;padding:10px 14px;border:1px solid var(--line);border-radius:10px;background:var(--raised);display:grid;gap:8px;color:var(--ink);font-size:13.5px}
.hx-theme.hj-task.is-settled{padding:4px 8px;background:none;border:0;margin:6px 0 2px}
.hj-task-head{display:flex;align-items:center;gap:8px}
.hj-task-label{font-weight:500}
.hj-task-count{margin-left:auto;color:var(--faint);font-size:12px;font-variant-numeric:tabular-nums}
.hj-task-steps{display:flex;flex-direction:column;gap:5px;margin:0;padding:0;list-style:none}
.hj-task-step{display:flex;align-items:baseline;gap:9px;color:var(--faint);line-height:1.4}
.hj-task-step.is-in_progress{color:var(--ink)}
.hj-task-step.is-completed{color:var(--muted)}
.hj-task-step.is-failed{color:var(--err)}
.hj-step-dot{width:13px;height:13px;flex:none;border-radius:50%;border:1.5px solid var(--line-2);display:inline-grid;place-items:center;font-size:9px;line-height:1;margin-top:2px;color:transparent}
.hj-task-step.is-in_progress .hj-step-dot{border-color:var(--brass);border-right-color:transparent;animation:hxa-spin 1s linear infinite}
.hj-task-step.is-completed .hj-step-dot{background:var(--ok);border-color:var(--ok);color:var(--ground)}
.hj-task-step.is-failed .hj-step-dot{border-color:var(--err)}
.hj-step-text{min-width:0}
.hj-step-failed{margin-left:auto;font-size:11.5px;color:var(--err)}
.hj-task-fold{display:flex;align-items:center;gap:8px;width:100%;border:0;background:none;padding:4px 2px;color:var(--muted);text-align:left;font-size:13px}
.hj-task-fold:hover{color:var(--ink)}
.hj-task-fold .hj-chev{margin-left:auto;display:inline-block;color:var(--faint);transition:transform .18s var(--ease-out,ease)}
.hj-task-fold[aria-expanded=true] .hj-chev{transform:rotate(90deg)}
.hj-task-fold .hj-step-dot{border:0;background:none;color:var(--ok);width:auto;height:auto;font-size:12px}
@media (prefers-reduced-motion:reduce){.hj-task-step.is-in_progress .hj-step-dot{animation:none;border-right-color:var(--brass)}}
`

    /** One stylesheet for the parts the app draws inside DSH's conversation, put in the page once. */
    function ensureConversationStyle() {
      if (typeof document === 'undefined' || document.getElementById('haxjobs-017j')) return
      const el = document.createElement('style')
      el.id = 'haxjobs-017j'
      el.textContent = THEME_CSS + HX_CSS + J_CSS + VIEW_CSS + TASK_CSS
      document.head.appendChild(el)
    }
    /** The window's icon: the Hax box. */
    function setFavicon() {
      const svg = config().brand?.mark
      if (!svg || typeof document === 'undefined') return
      let link = document.querySelector('link[rel="icon"]')
      if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link) }
      link.type = 'image/svg+xml'
      link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`
    }

    // Plan 029 C3: You, a settings-style page on the real model. Check Hax has you right, change it by hand or by
    // asking Hax, and decide what Hax may do. Values only: no sources, no confidence, no model paths on screen.

    const YOU_FORM_ONLY = 'Kept private'

    /** Every fact in the profile view, from every section. */
    function youFacts(profile) {
      return (profile?.sections ?? []).flatMap((s) => (s.facts ?? []).map((f) => ({ ...f, section: s.id })))
    }
    /** The facts under a path prefix, in the model's own order. */
    function factsUnder(profile, prefix) {
      return youFacts(profile).filter((f) => String(f.path ?? '').startsWith(prefix))
    }
    /** What the page shows for a fact: its words, or "Kept private" when it only ever goes in a form field. */
    function factText(f) {
      if (f?.usage === 'form_only') return YOU_FORM_ONLY
      return String(f?.display ?? '').trim() || 'Not known yet'
    }
    /** What Edit starts with: one item per line for a list, the plain words otherwise. */
    function factEditText(f) {
      const v = f?.value
      if (Array.isArray(v)) return v.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n')
      if (v && typeof v === 'object') return String(f?.display ?? '')
      return v == null ? '' : String(v)
    }
    /** The edit_fact body: the path, what was typed, the value the page showed as its guard, and the person's words. */
    function editPayload(f, typed) {
      return { op: 'edit_fact', path: f.path, value: String(typed ?? ''), expect: f.value, words: `Changed by hand in You: ${String(typed ?? '').trim().replace(/\s+/g, ' ')}` }
    }
    /** The change_fact body: the fact and the person's ask. */
    function askPayload(f, ask) {
      return { op: 'change_fact', path: f.path, ask: String(ask ?? '').trim() || `Change ${f.label ?? f.path}` }
    }
    /** What the page says after an edit: a tick, the new value when it changed under them, or the busy sentence. */
    function editOutcome(res, typed, shown) {
      if (res?.ok) return { state: 'saved', value: String(res.now ?? typed), note: '' }
      if (res?.busy) return { state: 'busy', value: shown, note: 'Hax is changing your record right now. Try again in a moment.', keep: String(typed ?? '') }
      if (res?.changed) return { state: 'changed', value: res.current == null ? shown : String(res.current), note: 'It changed while you were editing. Here it is now; your words are still in the box.', keep: String(typed ?? '') }
      return { state: 'error', value: shown, note: String(res?.error ?? 'That did not save.'), keep: String(typed ?? '') }
    }
    /** A section with no facts says what will go there, in one line. */
    function sectionEmpty(id) {
      return {
        overview: 'Hax reads your record and the search here.',
        work: 'Add a job and Hax can use it in your CV and your answers.',
        projects: 'Add something you built and Hax can lead with it.',
        skills: 'Skills appear here as Hax reads them from your material.',
        education: 'Add a qualification and Hax can put it on a form.',
        rtw: 'Tell Hax how you answer right-to-work questions.',
        when: 'Tell Hax when you can start and which shifts you want.',
        where: 'Tell Hax where you will work and how far you will travel.',
        pay: 'Tell Hax what pay makes a role worth taking.',
        answers: 'How Hax answers the questions forms ask again and again.',
        lines: 'The kinds of work Hax looks for you.',
        may: 'What Hax may do without asking.',
        accounts: 'Accounts Hax made for you.',
        notify: 'When Hax tells you something.',
        appearance: 'The theme, light or dark, and motion.',
      }[id] ?? 'Nothing here yet.'
    }
    /** A gap as a question, not the gap's own words: the first clause, asked plainly. */
    function gapQuestion(f) {
      const text = String(f?.label ?? '').replace(/\s*\(.*$/, '').split(/[;.]/)[0].trim()
      const bare = text.replace(/^No\s+/i, '').replace(/\s+in the model.*$/i, '').trim()
      if (!bare) return 'What can you tell Hax?'
      const firstWord = bare.split(' ')[0]
      const lead = firstWord.length > 1 && firstWord === firstWord.toUpperCase() ? bare : `${bare.charAt(0).toLowerCase()}${bare.slice(1)}`
      const q = `What can you tell Hax about ${lead}?`
      return q.length > 120 ? `${q.slice(0, 117)}…` : q
    }
    /** The value the bank would give for a question: the first model fact it names, in the person's words. */
    function bankAnswer(entry, profile) {
      const facts = youFacts(profile)
      for (const path of entry?.answer_from ?? []) {
        const f = facts.find((x) => x.path === path || String(x.path ?? '').startsWith(`${path}.`))
        if (f && f.usage !== 'history_only') return factText(f)
      }
      return 'Hax writes it for each form'
    }
    /** The modelling plan's proposed rules, open or answered, with their index in the plan. */
    function proposalsOf(modelling) {
      const plan = modelling && typeof modelling === 'object' && 'plan' in modelling ? modelling.plan : modelling
      const safe = plan ?? null
      const list = Array.isArray(safe?.proposed_rules) ? safe.proposed_rules : []
      return {
        plan: safe,
        rules: list.map((r, index) => ({ index, text: String(r?.text ?? ''), why: String(r?.why ?? ''), by: String(r?.raised_by ?? ''), answer: r?.answer ?? null, words: r?.words ?? null })).filter((r) => r.text),
      }
    }
    shape.proposalsOf = proposalsOf

    shape.gapQuestion = gapQuestion
    shape.bankAnswer = bankAnswer

    shape.youFacts = youFacts
    shape.factsUnder = factsUnder
    shape.factText = factText
    shape.factEditText = factEditText
    shape.editPayload = editPayload
    shape.askPayload = askPayload
    shape.editOutcome = editOutcome
    shape.sectionEmpty = sectionEmpty

    const YOU_NAV = [
      { group: 'You', items: [['overview', 'Overview'], ['work', 'Work'], ['projects', 'Projects'], ['skills', 'Skills'], ['education', 'Education']] },
      { group: 'Applying', items: [['lines', 'Lines of work'], ['rtw', 'Right to work'], ['when', 'When you can work'], ['where', 'Where you will work'], ['pay', 'Pay'], ['answers', 'Answers Hax gives']] },
      { group: 'Hax', items: [['may', 'What Hax may do'], ['accounts', 'Accounts Hax made'], ['notify', 'Notifications']] },
      { group: '', items: [['appearance', 'Appearance']] },
    ]
    const YOU_TITLE = Object.fromEntries(YOU_NAV.flatMap((g) => g.items))

    /** One row: a title, one plain line of meaning, the control on the right. Hover or focus shows Edit and Ask Hax. */
    function YouRow({ title, note, children, onAsk, askLabel = 'Ask Hax' }) {
      return h('div', { className: 'st-row' },
        h('div', { className: 'st-row-text' },
          h('div', { className: 'st-row-title' }, title),
          note ? h('div', { className: 'st-row-note' }, note) : null),
        h('div', { className: 'st-row-ctl' },
          onAsk ? h('button', { type: 'button', className: 'st-ask', onClick: onAsk }, askLabel) : null,
          children))
    }

    /** Edit in place: Save posts edit_fact with the value the page showed as its guard. */
    function EditableFact({ f, onAsk }) {
      const [edit, setEdit] = React.useState(false)
      const [typed, setTyped] = React.useState(() => factEditText(f))
      const [shown, setShown] = React.useState(() => factText(f))
      const [note, setNote] = React.useState('')
      const [saved, setSaved] = React.useState(false)
      const [busy, setBusy] = React.useState(false)
      React.useEffect(() => { setShown(factText(f)); setTyped(factEditText(f)) }, [f.path, f.display, f.value])
      const save = async () => {
        setBusy(true); setNote('')
        try {
          const out = await callOp(editPayload(f, typed))
          const r = editOutcome(out, typed, shown)
          setShown(r.value); setNote(r.note)
          if (r.state === 'saved') { setEdit(false); setSaved(true); setTimeout(() => setSaved(false), 1500); refresh() }
          else setTyped(r.keep ?? typed)
        } catch (e) { const r = editOutcome(e, typed, shown); setShown(r.value); setNote(r.note); setTyped(r.keep ?? typed) } finally { setBusy(false) }
      }
      if (edit) {
        return h('div', { className: 'st-edit' },
          h('textarea', { value: typed, rows: String(typed).includes('\n') ? 3 : 1, autoFocus: true, onChange: (e) => setTyped(e.target.value), 'aria-label': `New value for ${f.label}` }),
          h('button', { type: 'button', className: 'st-btn quiet', onClick: () => { setEdit(false); setTyped(factEditText(f)); setNote('') } }, 'Cancel'),
          h('button', { type: 'button', className: 'st-btn primary', disabled: busy, onClick: save }, busy ? 'Saving…' : 'Save'))
      }
      return h(React.Fragment, null,
        h('span', { className: 'st-value' }, shown),
        saved ? h('span', { className: 'st-tick', 'aria-hidden': 'true' }, '✓') : null,
        h('button', { type: 'button', className: 'st-btn', onClick: () => setEdit(true) }, 'Edit'),
        note ? h('p', { className: 'st-note', role: 'status' }, note) : null)
    }

    /** A fact as a row, with its note and controls. */
    function FactRow({ f, onAsk, ask = true }) {
      return h(YouRow, {
        title: f.label ?? '',
        note: f.meaning ?? '',
        onAsk: ask ? () => onAsk(f) : null,
      }, h(EditableFact, { f, onAsk: ask ? () => onAsk(f) : null }))
    }

    /** A row that opens in place: title, note, then the fact's details and the controls. */
    function OpeningFact({ f, onAsk }) {
      const [open, setOpen] = React.useState(false)
      return h('div', { className: `st-open${open ? ' is-open' : ''}` },
        h('button', { type: 'button', className: 'st-open-head', 'aria-expanded': open, onClick: () => setOpen(!open) },
          h('div', { className: 'st-row-text' },
            h('div', { className: 'st-row-title' }, f.label ?? ''),
            h('div', { className: 'st-row-note' }, firstLine(f))),
          h('span', { className: 'hx-chev', 'aria-hidden': 'true' }, open ? '⌄' : '›')),
        open ? h('div', { className: 'st-open-body' },
          h('p', { className: 'st-para' }, factText(f)),
          h('div', { className: 'st-row-ctl' },
            h('button', { type: 'button', className: 'st-ask', onClick: () => onAsk(f) }, 'Ask Hax')),
          h(EditableFact, { f, onAsk: () => onAsk(f) })) : null)
    }
    function firstLine(f) {
      const t = String(f?.display ?? '').replace(/\s+/g, ' ').trim()
      return t.length > 96 ? `${t.slice(0, 93)}…` : t
    }


    // Plan 016 S6: Hax's one card a day. The daily pick comes from the notes and the open gaps; an answer here is
    // written to the model without a chat (onboard_needs_answer), so the record grows as the person answers.
    function NeedCard({ need }) {
      const [text, setText] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [sent, setSent] = React.useState(false)
      const [error, setError] = React.useState(null)
      if (sent) {
        return h('div', { className: 'st-card' },
          h('div', { className: 'st-row-title' }, need.question),
          h('div', { className: 'st-row-ctl' }, h('span', { className: 'st-tick' }, 'Saved. That is today\'s question.')))
      }
      const save = async () => {
        setBusy(true); setError(null)
        try { await callOp({ op: 'onboard_needs_answer', id: need.id, value: text.trim() }); setSent(true); refresh() }
        catch (e) { setError(String(e && e.message ? e.message : e)) } finally { setBusy(false) }
      }
      return h('div', { className: 'st-card' },
        h('div', { className: 'st-row-title' }, need.question),
        h('div', { className: 'st-row-note' }, 'Hax still needs this. It is the one question for today; your answer goes into your record.'),
        h('div', { className: 'st-row-ctl st-q-answer' },
          h('textarea', { rows: 2, value: text, placeholder: 'Your answer', onChange: (e) => setText(e.target.value), 'aria-label': need.question }),
          h('button', { type: 'button', className: 'st-btn primary', disabled: busy || !text.trim(), onClick: save }, busy ? 'Saving...' : 'Save')),
        error ? h('div', { className: 'st-row-note' }, error) : null)
    }

    /** Hax still needs: today's one card, then the open gaps, or a thank you when there is nothing. */
    function NeedsBlock({ gaps, onTell }) {
      const [need, setNeed] = React.useState(null)
      React.useEffect(() => {
        let live = true
        fetch('/haxjobs/read?q=needs', { headers: { accept: 'application/json' } })
          .then((r) => r.json())
          .then((b) => { if (live && b && b.ok && b.data && b.data.card) setNeed(b.data.card) })
          .catch(() => {})
        return () => { live = false }
      }, [])
      return h(React.Fragment, null,
        need ? h(NeedCard, { need }) : null,
        gaps.length ? h('div', { className: 'st-cards' }, gaps.slice(0, 6).map((f) => h(QuestionCard, { key: f.path, f, onTell }))) : null,
        !gaps.length && !need ? h('p', { className: 'st-intro' }, 'Nothing right now. Thank you.') : null)
    }

    /** A question from a gap: the question in one line, an answer box, and the answer goes to Hax. */
    function QuestionCard({ f, onTell }) {
      const [text, setText] = React.useState('')
      const [sent, setSent] = React.useState(false)
      return h('div', { className: 'st-card' },
        h('div', { className: 'st-row-title' }, gapQuestion(f)),
        h('div', { className: 'st-row-note' }, 'Hax needs this to open more roles.'),
        sent
          ? h('div', { className: 'st-row-ctl' }, h('span', { className: 'st-tick' }, 'Sent to Hax'))
          : h('div', { className: 'st-row-ctl st-q-answer' },
            h('textarea', { rows: 2, value: text, placeholder: 'Your answer', onChange: (e) => setText(e.target.value), 'aria-label': gapQuestion(f) }),
            h('button', { type: 'button', className: 'st-btn primary', disabled: !text.trim(), onClick: () => { onTell(f, text.trim()); setSent(true) } }, 'Send')))
    }

    /** One proposed rule: what it would do, why Hax raises it, and Agree or Not agree, with the person's words. */
    function ProposalCard({ rule }) {
      const [words, setWords] = React.useState(rule.words ?? '')
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState(null)
      const answer = async (agree) => {
        setBusy(true); setError(null)
        try {
          await callOp({ op: 'agree_proposal', index: rule.index, agree, ...(words.trim() ? { words: words.trim() } : {}) })
          refresh()
        } catch (e) { setError(String(e?.message ?? e)); setBusy(false) }
      }
      return h('div', { className: 'st-card' },
        h('div', { className: 'st-row-title' }, rule.text),
        h('div', { className: 'st-row-note' }, rule.why),
        rule.answer
          ? h('div', { className: 'st-row-ctl' }, h('span', { className: 'st-tick' }, rule.answer === 'yes' ? 'You agreed' : 'You said no'))
          : h('div', { className: 'st-row-ctl st-q-answer' },
            h('textarea', { rows: 2, value: words, placeholder: 'Why, if you want to say', onChange: (e) => setWords(e.target.value), 'aria-label': `Why: ${rule.text}` }),
            h('div', { className: 'st-proposal-actions' },
              h('button', { type: 'button', className: 'st-btn quiet', disabled: busy, onClick: () => answer(false) }, 'Not agree'),
              h('button', { type: 'button', className: 'st-btn primary', disabled: busy, onClick: () => answer(true) }, busy ? 'Saving…' : 'Agree'))),
        error ? h('p', { className: 'st-note', role: 'alert' }, error) : null)
    }

    /** Appearance: the five themes as live previews, light or dark, and motion. */
    function AppearanceSection({ skin, theme, motionPref }) {
      const mode = theme === 'light' ? 'light' : 'dark'
      const seg = (options, value, onPick, label) => h('div', { className: 'st-seg', role: 'radiogroup', 'aria-label': label },
        options.map((o) => h('button', { key: o.value, type: 'button', role: 'radio', 'aria-checked': value === o.value, className: value === o.value ? 'on' : '', onClick: () => onPick(o.value) }, o.label)))
      return h(React.Fragment, null,
        h('h2', { className: 'st-h' }, 'Theme'),
        h('div', { className: 'sk-grid' }, SKINS.map((s2) => {
          const c = s2[mode]
          return h('button', {
            key: s2.id, type: 'button', className: `sk-card${skin === s2.id ? ' on' : ''}`, 'aria-pressed': skin === s2.id, 'aria-label': `${s2.name}: ${s2.note}`, onClick: () => setSkin(s2.id),
          },
            h('div', { className: 'sk-prev', style: { background: c.bg } },
              h('span', { style: { '--hj-accent': c.accent, '--hj-mark': c.ink, '--hj-mark-edge': c.ink, '--hj-mark-dots': c.ink, opacity: 0.95 } }, h(HaxMark, { size: 32, state: skin === s2.id ? 'working' : 'idle' })),
              h('span', { className: 'lines' }, h('i', { style: { width: '80%', background: c.ink, opacity: 0.85 } }), h('i', { style: { width: '55%', background: c.ink, opacity: 0.35 } }), h('i', { style: { width: '35%', background: c.accent } }))),
            h('div', { className: 'sk-name' }, h('span', null, s2.name), h('small', null, s2.note)))
        })),
        h(YouRow, { title: 'Light or dark', note: 'Each theme has both.', onAsk: null },
          seg([{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }], mode, setTheme, 'Light or dark')),
        h(YouRow, { title: 'Motion', note: 'Off also follows your computer’s reduce motion setting.', onAsk: null },
          seg([{ value: 'Full', label: 'Full' }, { value: 'Off', label: 'Off' }], motionPref, setMotion, 'Motion')),
        h('h2', { className: 'st-h' }, 'Hax'),
        h('p', { className: 'st-intro' }, 'Hax’s eye shows what it is doing: it rests when Hax is idle, reads along the visor while it works, hops when a job is done, and glows when something needs you.'),
        h('div', { className: 'sig-row' }, [['idle', 'Resting'], ['working', 'Working'], ['done', 'Done'], ['needs', 'Needs you']].map(([state, label]) => h('figure', { key: state }, h(HaxMark, { size: 48, state }), h('figcaption', null, label)))))
    }

    function YouProfilePage({ useCampaign, useTheme, useMotion, useSkin, select }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const profile = data?.profileView
      const [section, setSection] = React.useState('overview')
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      const motionPref = useMotion ? useMotion((m) => m) : 'Full'
      const skin = useSkin ? useSkin((k) => k) : 'hax'
      const tell = (f, answer) => { startTask(`You asked me: ${gapQuestion(f)} My answer is: ${answer}`); select(null) }
      const [q, setQ] = React.useState('')
      const lines = roleLines(data?.roles, data?.profiles)
      const ask = async (f) => {
        const text = `Change ${f.label ?? f.path}: ${factText(f)}. What should it say?`
        startTask(text); select(null)
      }
      const choose = (id) => setSection(id)
      const match = (t) => !q || t.toLowerCase().includes(q.toLowerCase())
      const facts = (prefix) => factsUnder(profile, prefix)
      const items = (prefix) => facts(prefix).map((f) => h(OpeningFact, { key: f.path, f, onAsk: ask }))
      const rowFacts = (prefix) => facts(prefix).map((f) => h(FactRow, { key: f.path, f, onAsk: ask }))
      const note = (prefix) => facts(prefix)[0]?.meaning ?? ''
      const empty = (id) => h('p', { className: 'st-intro' }, sectionEmpty(id))
      const groups = (prefix) => {
        const by = {}
        for (const f of facts(prefix)) {
          const kind = String(f.value?.kind ?? 'other')
          ;(by[kind] ??= []).push(f)
        }
        return by
      }
      const skills = () => {
        const by = groups('skill/')
        const names = { language: 'Languages', framework: 'Frameworks', library: 'Libraries', tool: 'Tools', practice: 'Ways of working', platform: 'Platforms', other: 'Other' }
        return Object.entries(by).map(([k, list]) => h('div', { key: k },
          h('h2', { className: 'st-h' }, names[k] ?? k),
          h('div', { className: 'st-chips' }, list.map((f) => h('span', { key: f.path, className: 'st-chip' }, f.value?.name ?? f.label)))))
      }
      const body = () => {
        if (section === 'overview') {
          const open = openCount(data?.today)
          const read = data?.brief ? `${open ? `${open} ${open === 1 ? 'thing needs' : 'things need'} you` : 'Nothing needs you'}${(data.brief.roles?.to_send ?? 0) ? `; ${data.brief.roles.to_send} ready to send.` : '.'}` : ''
          const gaps = factsUnder(profile, 'gap/')
          return h(React.Fragment, null,
            h('p', { className: 'st-read' }, read || 'Reading your record…'),
            h('h2', { className: 'st-h' }, 'Hax still needs'),
            h(NeedsBlock, { gaps, onTell: tell }),
            h('h2', { className: 'st-h' }, 'Your lines of work'),
            lines.length
              ? lines.map((l) => h(YouRow, { key: l.id, title: l.name, note: `${l.roles.length} open roles Hax thinks you fit`, onAsk: null },
                h('button', { type: 'button', className: 'st-btn', onClick: () => select(KEY('roles')) }, 'See roles')))
              : empty('lines'),
            h('h2', { className: 'st-h' }, 'Hax’s proposals'),
            (() => {
              const P = proposalsOf(data?.modelling)
              if (!P.plan) return h('p', { className: 'st-intro' }, 'Hax has no proposals right now. Ask Hax to build a modelling plan and they will appear here.')
              if (!P.rules.length) return h('p', { className: 'st-intro' }, 'The plan has no proposed rules to answer.')
              return h('div', { className: 'st-cards' }, P.rules.map((r) => h(ProposalCard, { key: r.index, rule: r })))
            })())
        }
        if (section === 'work') return h(React.Fragment, null, h('h2', { className: 'st-h' }, 'Jobs'), items('experience/').length ? items('experience/') : empty('work'))
        if (section === 'projects') return h(React.Fragment, null, h('h2', { className: 'st-h' }, 'What you have built'), items('project/').length ? items('project/') : empty('projects'))
        if (section === 'skills') return skills()
        if (section === 'education') return h(React.Fragment, null, h('h2', { className: 'st-h' }, 'Qualifications'), facts('education/').length ? facts('education/').map((f) => h(FactRow, { key: f.path, f, onAsk: ask })) : empty('education'))
        if (section === 'rtw') return h(React.Fragment, null, h('p', { className: 'st-intro' }, 'The wording Hax uses, and the parts kept for forms only.'), rowFacts('person/right-to-work.').length ? rowFacts('person/right-to-work.') : empty('rtw'))
        if (section === 'when') return h(React.Fragment, null, rowFacts('person/availability.').length ? rowFacts('person/availability.') : empty('when'))
        if (section === 'where') return h(React.Fragment, null, rowFacts('preference/location.').length ? rowFacts('preference/location.') : empty('where'))
        if (section === 'pay') return h(React.Fragment, null, rowFacts('preference/pay.').length ? rowFacts('preference/pay.') : empty('pay'))
        if (section === 'answers') {
          const entries = Array.isArray(data?.bank?.entries) ? data.bank.entries : []
          const known = entries.map((en) => ({ en, value: bankAnswer(en, profile) })).filter((x) => x.value !== 'Hax writes it for each form')
          const rest = entries.length - known.length
          if (!entries.length) return empty('answers')
          return h(React.Fragment, null,
            h('p', { className: 'st-intro' }, 'How Hax answers questions forms ask again and again.'),
            known.length
              ? known.slice(0, 14).map(({ en, value }) => h(YouRow, { key: en.id, title: en.question || en.id, note: '', onAsk: () => { startTask(`Change how you answer "${en.question}": `); select(null) } },
                h('span', { className: 'st-value' }, value)))
              : h('p', { className: 'st-intro' }, 'No answer of yours is on the page yet; Hax writes these from your record for each form.'),
            rest > 0 ? h('p', { className: 'st-intro' }, `${rest} more ${rest === 1 ? 'question is' : 'questions are'} answered from your record when a form asks.`) : null)
        }
        if (section === 'may') return h(React.Fragment, null,
          h('p', { className: 'st-intro' }, 'Hax asks you first for anything outside your rules.'),
          h('h2', { className: 'st-h' }, 'Always yours'),
          h('p', { className: 'st-intro' }, 'Signing anything, fees, accepting an offer, your passwords, and anything on a site that asks for a person. No switch changes that.'))
        if (section === 'accounts') {
          const list = Array.isArray(data?.accounts?.accounts) ? data.accounts.accounts : []
          if (!list.length) return h(React.Fragment, null, h('p', { className: 'st-intro' }, 'No accounts are recorded yet. Hax never stores a password here.'))
          return h(React.Fragment, null,
            h('p', { className: 'st-intro' }, 'Sites where you have an account, and how to sign in. No password is kept here.'),
            list.map((a) => h(YouRow, { key: `${a.host}:${a.site}`, title: a.site || a.host, note: `${a.host}${a.method ? ` · sign in with ${a.method}` : ''}${a.created ? ` · made ${roleDate({ first_seen_at: a.created })}` : ''}`, onAsk: null },
              a.host ? h('a', { className: 'st-btn', href: `https://${a.host}`, target: '_blank', rel: 'noreferrer' }, 'Open') : null)))
        }
        if (section === 'notify') return h(React.Fragment, null, h('p', { className: 'st-intro' }, 'Notifications are not set up yet. Hax tells you in the app when something needs you.'))
        if (section === 'appearance') return h(AppearanceSection, { skin, theme, motionPref })
        if (section === 'lines') return h(React.Fragment, null, h('p', { className: 'st-intro' }, 'The kinds of work Hax looks for you, from your profiles.'), lines.map((l) => h(YouRow, { key: l.id, title: l.name, note: `${l.roles.length} open roles`, onAsk: null }, h('button', { type: 'button', className: 'st-btn', onClick: () => select(KEY('roles')) }, 'See roles'))))
        return empty(section)
      }
      return h('div', { className: 'hx-theme st-frame', 'data-page': 'you' },
        h(HxStyleTag),
        h('nav', { className: 'st-nav', 'aria-label': 'You' },
          h('label', { className: 'st-search' }, h('span', { className: 'sr' }, 'Search'), h('input', { value: q, placeholder: 'Search', onChange: (e) => setQ(e.target.value) })),
          YOU_NAV.map((g) => {
            const list = g.items.filter(([, t]) => match(t))
            if (!list.length) return null
            return h('div', { key: g.group || 'foot', className: 'st-group' },
              list.map(([id, t]) => h('button', { key: id, type: 'button', className: `st-item${section === id ? ' on' : ''}`, onClick: () => choose(id) }, h('span', { className: 'st-item-in' }, t))))
          })),
        h('div', { className: 'st-body' },
          h('header', { className: 'st-head' }, h('span', { className: 'st-head-who' }, h(HaxMark, { size: 18, state: 'idle' }), h('span', null, YOU_TITLE[section] ?? 'You'))),
          h('section', { className: 'st-content' }, profile ? body() : h('p', { className: 'st-intro' }, data?.loading ? 'Reading your record…' : 'Your record could not be read.'))))
    }
    shape.youNav = () => YOU_NAV
// Plan 029 B2: the view table. Hax writes a fenced block; the language names a view, which is drawn from live data
// through GET /haxjobs/read. Hax names things by id and never writes what a view shows, so a view cannot show anything
// Hax made up. One wrapper gives every view the same manners: a quiet placeholder while the fence is still streaming,
// the plain code block when the body is junk, the plain code block again if the view throws, and one enter animation.
// Local choices (a deck card put Later, a choice already answered) live in one store, `haxjobs.views.v1`.

    const VIEW_KEY = 'haxjobs.views.v1'
    const viewSeen = new Set()
    const VIEW_CSS = `
.hj-view{margin:0;padding:0}
.hj-wait{display:flex;align-items:center;gap:8px;min-height:34px;padding:2px 0;color:var(--muted);font-size:13.5px}
.hj-view > .hj-objects{margin:2px 0}
.hj-view > .hj-choice{margin:2px 0}
/* B3: the deck */
.hj-deck{display:flex;flex-direction:column;gap:12px;outline:none}
.hj-deck:focus-visible{outline:2px solid var(--accent);outline-offset:4px;border-radius:14px}
.hj-deck-stack{position:relative;height:196px}
.hj-card{position:absolute;inset:0;display:flex;flex-direction:column;gap:8px;background:var(--paper);border:1px solid var(--line2);border-radius:14px;padding:16px 18px;box-shadow:var(--shadow);overflow:hidden;cursor:grab}
.hj-card:active{cursor:grabbing}
.hj-card-top{z-index:3}
.hj-card-top + .hj-card{z-index:2}
.hj-card-top + .hj-card + .hj-card{z-index:1}
.hj-card-body{display:flex;flex-direction:column;gap:6px;min-height:0}
.hj-card-head{display:flex;align-items:center;gap:8px}
.hj-dot{width:7px;height:7px;border-radius:50%;background:var(--accent);flex:none}
.hj-card-kind{font-size:11.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--ink3);font-weight:600}
.hj-card-when{margin-left:auto;font-size:12.5px;color:var(--ink3);font-variant-numeric:tabular-nums}
.hj-card-title{font-family:var(--serif);font-size:19px;line-height:1.3;font-weight:600;margin:2px 0 0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hj-card-why{font-size:13.5px;line-height:1.45;color:var(--ink2);margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hj-swipe-right,.hj-swipe-left{position:absolute;top:18px;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;pointer-events:none}
.hj-swipe-right{right:18px;color:var(--accent-text)}
.hj-swipe-left{left:18px;color:var(--ink3)}
.hj-deck-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.hj-deck-foot{display:flex;align-items:center;gap:12px;color:var(--ink3);font-size:12px}
.hj-deck-count{font-variant-numeric:tabular-nums}
.hj-deck-keys{margin-left:auto;color:var(--ink3)}
.hj-deck-preview{border:1px solid var(--line);border-radius:12px;background:var(--sunk);padding:10px 12px;display:grid;gap:5px}
.hj-deck-preview-head{font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:var(--ink3);font-weight:600}
.hj-deck-row{display:flex;gap:12px;font-size:13px;color:var(--ink2);min-width:0}
.hj-deck-k{flex:none;width:92px;color:var(--ink3)}
.hj-deck-v{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hj-deck-empty{display:flex;flex-direction:column;gap:6px;color:var(--ink3);font-size:14px;padding:6px 0}
.hj-receipt-line{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--ink2);padding:2px 0;min-width:0}
.hj-receipt-line > span:nth-child(2){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hj-receipt-tick{color:var(--accent);flex:none}
.hj-receipt-time{margin-left:auto;color:var(--ink3);font-variant-numeric:tabular-nums;flex:none}
/* B4: roles, preview, schedule */
.hj-roles{display:flex;flex-direction:column;gap:1px}
.hj-roles-title{font-size:11.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--ink3);font-weight:600;padding:2px 0 6px}
.hj-roles-row{display:flex;align-items:center;gap:12px;width:100%;border:0;background:none;padding:8px;border-radius:9px;text-align:left;color:var(--ink);min-width:0}
.hj-roles-row:hover{background:var(--sunk)}
.hj-tile{width:28px;height:28px;flex:none;border-radius:7px;border:1px solid var(--line2);background:var(--paper);display:grid;place-items:center;font-size:12.5px;font-weight:600;color:var(--ink2)}
.hj-roles-text{display:flex;flex-direction:column;min-width:0;gap:1px}
.hj-roles-text b{font-weight:600;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hj-roles-text span{font-size:12.5px;color:var(--ink3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hj-roles-date{margin-left:auto;flex:none;font-size:12px;color:var(--ink3);font-variant-numeric:tabular-nums}
.hj-preview{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:10px;background:var(--paper);overflow:hidden}
.hj-preview-group + .hj-preview-group{border-top:1px solid var(--line)}
.hj-preview-head{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;padding:10px 12px;text-align:left;color:var(--ink)}
.hj-preview-head:hover{background:var(--sunk)}
.hj-preview-title{font-size:13.5px;font-weight:500;flex:none;min-width:64px}
.hj-preview-count{font-size:11.5px;color:var(--ink3);font-variant-numeric:tabular-nums}
.hj-preview-head .hj-chev{margin-left:auto;color:var(--ink3);transition:transform .18s var(--ease, ease);display:inline-block}
.hj-preview-group.open .hj-chev{transform:rotate(90deg)}
.hj-preview-line{margin:0;padding:0 12px 10px 86px;font-size:13px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hj-preview-body{padding:0 12px 10px 86px;display:grid;gap:4px}
.hj-preview-body p{margin:0;font-size:13px;color:var(--ink2);line-height:1.45}
.hj-preview-q{display:block;color:var(--ink3);font-size:12.5px}
.hj-preview-empty,.hj-schedule-empty{color:var(--ink3);font-size:13.5px;padding:2px 0}
.hj-schedule{display:flex;flex-direction:column;gap:1px}
.hj-schedule-row{display:flex;gap:14px;width:100%;border:0;background:none;padding:9px 8px;border-radius:9px;text-align:left;color:var(--ink);min-width:0}
.hj-schedule-row:hover{background:var(--sunk)}
.hj-schedule-when{flex:none;width:88px;font-size:12.5px;color:var(--ink3);font-variant-numeric:tabular-nums}
.hj-schedule-row.is-today .hj-schedule-when{color:var(--accent-text, var(--accent));font-weight:600}
.hj-schedule-row.is-late .hj-schedule-when{color:var(--due)}
.hj-schedule-what{display:flex;flex-direction:column;min-width:0;gap:1px}
.hj-schedule-what b{font-weight:500;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hj-schedule-what span{font-size:12.5px;color:var(--ink3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
`

    function loadViewChoices() {
      try {
        const v = JSON.parse(globalThis.localStorage?.getItem(VIEW_KEY) ?? '{}')
        return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
      } catch { return {} }
    }
    const viewChoices = createStore(loadViewChoices())
    /** The one key for a local choice: the kind, the id, and the day (the deck's Later comes back tomorrow). */
    function viewKey(kind, id, day = todayKey()) { return `${kind}:${id}:${day}` }
    /** Reads a local choice; `ever` is for answers that outlive the day (a choice Hax asked). */
    function viewChoice(kind, id, { day = todayKey() } = {}) { return viewChoices.getSnapshot()[viewKey(kind, id, day)] ?? null }
    /** Writes or clears one local choice; null clears, so Undo is one call. */
    function setViewChoice(kind, id, value, { day = todayKey() } = {}) {
      const all = { ...viewChoices.getSnapshot() }
      const key = viewKey(kind, id, day)
      if (value == null) delete all[key]
      else all[key] = value
      viewChoices.set(all)
      try { globalThis.localStorage?.setItem(VIEW_KEY, JSON.stringify(all)) } catch {}
    }

    /** The role ids in a `role` fence: one per line, or a JSON list; anything else is dropped. */
    function parseRoleIds(code) {
      const text = String(code ?? '').trim()
      let items = []
      try { const j = JSON.parse(text); items = Array.isArray(j) ? j : [j?.app_id ?? j] } catch { items = text.split(/[\s,]+/) }
      return [...new Set(items.map((x) => String(x ?? '').trim()).filter((x) => isRoleId(x)))].slice(0, 6)
    }

    /** A `choice` fence: a question and two to five answers. JSON, or the question then "- answer" lines. */
    function parseChoice(code) {
      const text = String(code ?? '').trim()
      let question = ''
      let options = []
      try {
        const j = JSON.parse(text)
        question = typeof j?.question === 'string' ? j.question.trim() : ''
        options = Array.isArray(j?.options) ? j.options : []
      } catch {
        for (const line of text.split('\n')) {
          const m = line.match(/^\s*[-*]\s+(.+)$/)
          if (m) options.push(m[1])
          else if (line.trim() && !options.length) question = question ? `${question} ${line.trim()}` : line.trim()
        }
      }
      options = [...new Set(options.map((o) => String(typeof o === 'object' && o ? (o.label ?? o.text ?? '') : o).trim()).filter(Boolean))].slice(0, 5)
      return options.length >= 2 ? { question, options } : null
    }

    /** The hash a choice is remembered by: the chat and the question's own words. */
    function choiceId(sessionId, code) {
      let x = 0
      for (const ch of `${sessionId}\n${code}`) x = (Math.imul(x, 31) + ch.charCodeAt(0)) | 0
      return `${sessionId}:${(x >>> 0).toString(36)}`
    }

    /** A quiet one-line placeholder while the fence is still arriving; TextShimmer when DSH has it. */
    function ViewWait({ text }) {
      let P = null
      try { P = require('@deepseek-ai/dsh-client-ui-primitives') } catch {}
      return h('div', { className: 'hj-wait' },
        P && P.TextShimmer ? h(P.TextShimmer, { active: true }, text) : h('span', { className: 'hx-scan' }, text))
    }

    /** A view that throws shows the plain code block for that fence, never the page. */
    let ViewBoundary = null
    function viewBoundary() {
      if (ViewBoundary) return ViewBoundary
      ViewBoundary = class ViewBoundary extends React.Component {
        constructor(props) { super(props); this.state = { failed: false } }
        static getDerivedStateFromError() { return { failed: true } }
        componentDidCatch(error) { console.warn('haxjobs: a view failed, so its block shows', error) }
        render() { return this.state.failed ? this.props.fallback : this.props.children }
      }
      return ViewBoundary
    }

    /** The one shell every view sits in: the theme pair, the enter once, the Motion setting. */
    function ViewShell({ lang, seen, useMotion, children }) {
      const { motion } = motionLib()
      const mode = useMotion ? useMotion((m) => m) : 'Full'
      return h(MotionRoot, { pref: mode },
        h(motion.div, {
          className: `hx-theme hj-view hj-view-${lang}`,
          'data-view': lang,
          initial: seen ? false : { opacity: 0, y: MOTION.rise },
          animate: { opacity: 1, y: 0 },
          transition: MOTION.enter,
        }, children))
    }

    /** The role view: one card per id, where it stands and the way in. */
    function RoleView({ value, useCampaign }) {
      return h('div', { className: 'hj-objects' }, value.ids.map((id) => h(RoleObject, { key: id, id, useCampaign })))
    }

    /** The choice view: the question and its buttons; the answer is the person's reply and is remembered. */
    function ChoiceView({ value, code, sessionId, useViews }) {
      const all = useViews ? useViews((s) => s) : viewChoices.getSnapshot()
      const id = choiceId(sessionId ?? '', String(code ?? ''))
      const key = viewKey('choice', id, '*')
      const chosen = all[key] ?? null
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState(null)
      const pick = async (text) => {
        if (chosen || busy) return
        setBusy(true); setError(null)
        try {
          await sendToHax(sessionId, text)
          setViewChoice('choice', id, text, { day: '*' })
        } catch (e) { setError(String(e?.message ?? e)) } finally { setBusy(false) }
      }
      return h('div', { className: 'hj-choice', role: 'group', 'aria-label': value.question || 'Hax asks' },
        value.question ? h('p', { className: 'hj-choice-q' }, value.question) : null,
        h('div', { className: 'hj-actions' }, value.options.map((o) => h('button', {
          key: o, type: 'button', className: `hx-btn${chosen === o ? ' hx-primary' : ''}`, disabled: Boolean(chosen) || busy, 'aria-pressed': chosen === o, onClick: () => pick(o),
        }, o))),
        chosen ? h('p', { className: 'hx-faint' }, 'Sent to Hax.') : null,
        error ? h('p', { className: 'hj-err', role: 'alert' }, error) : null)
    }

    /**
     * The table: every fenced block Hax can draw. `parse(code, meta)` returns a value, or null for the code block;
     * `View` draws the value. Later slices add deck, roles, preview and schedule here and nothing else changes.
     */
    const VIEW_TABLE = {
      role: {
        waiting: 'Bringing up the role…',
        parse: (code) => { const ids = parseRoleIds(code); return ids.length ? { ids } : null },
        View: RoleView,
      },
      choice: {
        waiting: 'Writing the question…',
        parse: (code) => parseChoice(code),
        View: ChoiceView,
      },
      deck: {
        waiting: 'Gathering what needs you…',
        parse: () => ({}),
        View: DeckView,
      },
      roles: {
        waiting: 'Bringing the roles up…',
        parse: (code) => parseRolesList(code),
        View: RolesView,
      },
      pack: {
        waiting: 'Reading the pack…',
        parse: (code) => parsePack(code),
        View: PackView,
      },
      preview: {
        waiting: 'Reading what would go out…',
        parse: (code, meta) => parsePreview(code, meta),
        View: PreviewView,
      },
      schedule: {
        waiting: 'Checking the dates…',
        parse: (code, meta) => parseSchedule(code, meta),
        View: ScheduleView,
      },
    }

    /** The one layer every language shares: placeholder, parse, boundary, enter. */
    function ViewLayer(props) {
      const entry = VIEW_TABLE[props.lang]
      if (!entry) return props.children
      const key = `${props.lang}\u0000${String(props.code ?? '')}`
      const [seen] = React.useState(() => {
        const before = viewSeen.has(key)
        viewSeen.add(key)
        return before
      })
      const value = React.useMemo(() => {
        try { return entry.parse(String(props.code ?? ''), props.meta) } catch { return null }
      }, [props.code, props.meta])
      if (props.streaming) return h(ViewShell, { lang: props.lang, seen, useMotion: props.useMotion },
        h(ViewWait, { text: entry.waiting }))
      if (value == null) return props.children
      const Boundary = viewBoundary()
      return h(Boundary, { fallback: props.children },
        h(ViewShell, { lang: props.lang, seen, useMotion: props.useMotion }, h(entry.View, { ...props, value })))
    }

    // What the tests and the other pages may ask the table.
    shape.views = () => Object.keys(VIEW_TABLE)
    shape.parseView = (lang, code, meta) => {
      const entry = VIEW_TABLE[lang]
      if (!entry) return undefined
      try { return entry.parse(String(code ?? ''), meta) } catch { return null }
    }
    shape.viewKey = viewKey
    shape.viewChoices = () => viewChoices.getSnapshot()
    shape.setViewChoice = setViewChoice
    shape.deckCards = deckCards
    shape.primaryAnswer = primaryAnswer
    shape.dismissAnswer = dismissAnswer
    shape.sendRows = sendRows
    shape.previewRows = previewRows
    shape.parseRolesList = parseRolesList
    shape.parsePreview = parsePreview
    shape.parsePack = parsePack
    shape.parseSchedule = parseSchedule
    shape.scheduleRows = scheduleRows
    shape.previewGroups = previewGroups
    shape.answerPairs = answerPairs

    // ---- B4: a short list of roles, what would go out, and the dates that matter. ----

    /** A `roles` fence: an optional "# Title" first line, then app ids one per line, at most eight. */
    function parseRolesList(code) {
      const lines = String(code ?? '').split('\n').map((l) => l.trim()).filter(Boolean)
      let title = ''
      if (lines[0]?.startsWith('#')) title = lines.shift().replace(/^#+\s*/, '').trim()
      const ids = lines.map((l) => l.replace(/^[-*]\s*/, '')).filter((x) => isRoleId(x))
      const unique = [...new Set(ids)].slice(0, 8)
      return unique.length ? { title, ids: unique } : null
    }

    /** A `preview` fence: one app id, and optionally a meta word naming one group. */
    function parsePreview(code, meta) {
      const first = String(code ?? '').trim().split(/\s+/)[0] ?? ''
      if (!isRoleId(first)) return null
      const group = ['cv', 'answers', 'message'].includes(String(meta ?? '').trim().toLowerCase()) ? String(meta).trim().toLowerCase() : null
      return { appId: first, group }
    }

    /** A `schedule` fence: a number of days (body or meta), two by default; junk is not a schedule. */
    function parseSchedule(code, meta) {
      const body = String(code ?? '').trim()
      const m = (body || String(meta ?? '')).match(/^\s*(\d{1,2})\s*$/)
      if (!m && body !== '') return null
      const days = m ? Math.min(31, Math.max(1, Number(m[1]))) : 2
      return { days }
    }

    /** The dates that matter in the next `days` days: deadlines and interviews, soonest first, overdue kept. */
    function scheduleRows(next, { days = 2, now = new Date() } = {}) {
      const end = new Date(now)
      end.setDate(end.getDate() + days)
      end.setHours(23, 59, 59, 999)
      const start = new Date(now)
      start.setHours(0, 0, 0, 0)
      const rows = (Array.isArray(next?.steps) ? next.steps : [])
        .filter((s) => s && s.due)
        .map((s) => {
          const at = new Date(s.due)
          const today = !Number.isNaN(at.getTime()) && at.toDateString() === now.toDateString()
          return { id: `${s.app_id}:${s.step}`, app_id: s.app_id, at, due: s.due, when: when(s.due), step: shortStep(s.step), today, overdue: at < now && !today }
        })
        .filter((r) => !Number.isNaN(r.at.getTime()) && r.at >= start && r.at <= end)
        .sort((a, b) => a.at - b.at)
      return rows.slice(0, 8)
    }

    /** A role's answers.md as question and answer pairs, claims stripped: values only. */
    function answerPairs(text) {
      const clean = (line) => String(line ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim()
      const body = String(text ?? '')
      const headings = /^## /m.test(body)
      const pairs = []
      let question = ''
      let skip = false
      for (const raw of body.split('\n')) {
        const line = clean(raw)
        if (!line) continue
        if (line.startsWith('#')) {
          if (line.startsWith('## ')) {
            question = line.slice(3).trim()
            skip = /^questions? for (the )?owner/i.test(question)
          }
          continue
        }
        if (skip) continue
        if (question) { pairs.push({ q: question, a: line }); question = '' }
        else if (!headings) pairs.push({ q: '', a: line })
      }
      return pairs
    }

    /** The groups a preview shows: CV, answers and message, values only. */
    function previewGroups(papers) {
      const by = Object.fromEntries((papers ?? []).map((p) => [p.name, p.text]))
      const fields = sendRows(by['SEND.md'])
      const pick = (re) => fields.find((r) => re.test(r.label))?.value ?? null
      const cv = pick(/^cv$/i) ?? pick(/curriculum|resume/i)
      const answers = answerPairs(String(by['answers.md'] ?? '').replace(/^\s*[-*]\s+/gm, ''))
      const message = String(by['cover.md'] ?? '').replace(/^#.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim()
      const groups = [
        { id: 'cv', title: 'CV', rows: cv ? [String(cv).split('/').pop()] : [] },
        { id: 'answers', title: 'Answers', rows: answers.slice(0, 6) },
        { id: 'message', title: 'Message', rows: message ? [message.length > 220 ? `${message.slice(0, 218)}…` : message] : [] },
      ]
      return groups.filter((g) => g.rows.length)
    }

    /** The roles view: two-line rows, a first-letter tile, the date on the right; a row opens the dossier. */
    function RolesView({ value, useCampaign }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const index = data?.roles?.roles ?? {}
      const { motion } = motionLib()
      const [dossier, setDossier] = React.useState(null)
      return h('div', { className: 'hj-roles' },
        value.title ? h('div', { className: 'hj-roles-title' }, value.title) : null,
        value.ids.map((id, i) => {
          const r = index[id] ?? {}
          const company = r.company ?? ''
          const role = r.role ?? roleTitle(id)
          const date = r.first_seen_at ? new Date(r.first_seen_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''
          return h(motion.div, { key: id, initial: { opacity: 0, x: -4 }, animate: { opacity: 1, x: 0 }, transition: { delay: Math.min(i, 8) * MOTION.stagger, ...MOTION.fast } },
            h('button', { type: 'button', className: 'hj-roles-row', onClick: () => setDossier({ id, title: company ? `${company}, ${role}` : role }) },
              h('span', { className: 'hj-tile', 'aria-hidden': 'true' }, (company || role || '?').slice(0, 1).toUpperCase()),
              h('span', { className: 'hj-roles-text' }, h('b', null, company || roleTitle(id)), company && role ? h('span', null, role) : null),
              date ? h('span', { className: 'hj-roles-date' }, date) : null))
        }),
        dossier ? h(DossierSheet, { id: dossier.id, title: dossier.title, onClose: () => setDossier(null) }) : null)
    }

    /** What would go out: CV, answers, message, each a row that opens. Values only. */
    /** Plan 015: a `pack` fence, one role's score, pieces, company facts and the reader's doubts. */
    function parsePack(code) {
      const first = String(code ?? '').trim().split(/\s+/)[0] ?? ''
      return isRoleId(first) ? { appId: first } : null
    }

    function PackView({ value }) {
      const [pack, setPack] = React.useState(null)
      React.useEffect(() => {
        let live = true
        globalThis.fetch(`/haxjobs/read?q=role&app=${encodeURIComponent(value.appId)}`, { headers: { accept: 'application/json' } })
          .then((r) => r.json())
          .then((b) => { if (live) setPack(b.ok ? b.data?.pack ?? {} : {}) })
          .catch(() => { if (live) setPack({}) })
        return () => { live = false }
      }, [value.appId])
      if (pack === null) return h(ViewWait, { text: 'Reading the pack…' })
      const score = pack.score
      const cv = pack.cv
      if (!score && !cv) return h('p', { className: 'hj-preview-empty' }, 'This role has no pack yet.')
      const pieces = pack.plan?.pieces ?? []
      const pieceRows = pieces.slice(0, 8).map((p) => h('p', { key: p.id }, h('span', { className: 'hj-preview-q' }, p.route + ': '), p.question))
      const doubtRows = (pack.read?.sections ?? []).filter((s) => s.doubt || s.interview_question).slice(0, 8)
        .map((s) => h('p', { key: s.question }, h('span', { className: 'hj-preview-q' }, s.question), h('span', null, [s.doubt, s.interview_question].filter(Boolean).join(' / '))))
      const scoreHead = h('div', { className: 'hj-preview-head' },
        h('span', { className: 'hj-preview-title' }, score ? `${score.verdict} ${score.score}, ${score.class}` : 'Packed'),
        h('span', { className: 'hj-preview-count' }, score?.profile ?? ''))
      const readerHead = h('div', { className: 'hj-preview-head' },
        h('span', { className: 'hj-preview-title' }, 'The reader'),
        h('span', { className: 'hj-preview-count' }, String(pack.read?.sections?.length ?? 0)))
      return h('div', { className: 'hj-preview' },
        h('div', { className: 'hj-preview-group open' }, scoreHead,
          h('div', { className: 'hj-preview-body' }, h('p', null, cv?.cv_note ?? 'The CV is not planned yet.'), ...pieceRows)),
        h('div', { className: 'hj-preview-group' }, readerHead,
          h('div', { className: 'hj-preview-body' }, ...doubtRows)))
    }

    function PreviewView({ value }) {
      const { motion, AnimatePresence } = motionLib()
      const [groups, setGroups] = React.useState(null)
      const [open, setOpen] = React.useState({})
      React.useEffect(() => {
        let live = true
        globalThis.fetch(`/haxjobs/read?q=role&app=${encodeURIComponent(value.appId)}`, { headers: { accept: 'application/json' } })
          .then((r) => r.json())
          .then((b) => { if (live) setGroups(b.ok ? previewGroups(b.data?.papers) : []) })
          .catch(() => { if (live) setGroups([]) })
        return () => { live = false }
      }, [value.appId])
      if (groups === null) return h(ViewWait, { text: 'Reading what would go out…' })
      const shown = value.group ? groups.filter((g) => g.id === value.group) : groups
      if (!shown.length) return h('p', { className: 'hj-preview-empty' }, 'Nothing is prepared for this one yet.')
      return h('div', { className: 'hj-preview' }, shown.map((g) => h('div', { key: g.id, className: `hj-preview-group${open[g.id] ? ' open' : ''}` },
        h('button', { type: 'button', className: 'hj-preview-head', 'aria-expanded': Boolean(open[g.id]), onClick: () => setOpen({ ...open, [g.id]: !open[g.id] }) },
          h('span', { className: 'hj-preview-title' }, g.title),
          h('span', { className: 'hj-preview-count' }, g.rows.length === 1 && g.id !== 'answers' ? '' : `${g.rows.length}`),
          h('span', { className: 'hj-chev', 'aria-hidden': 'true' }, '›')),
        h(AnimatePresence, { initial: false }, open[g.id]
          ? h(motion.div, { key: 'body', initial: { height: 0, opacity: 0 }, animate: { height: 'auto', opacity: 1 }, exit: { height: 0, opacity: 0 }, transition: MOTION.enter, style: { overflow: 'hidden' } },
            h('div', { className: 'hj-preview-body' }, g.rows.map((r, i) => h('p', { key: i }, typeof r === 'object' && r ? [r.q ? h('span', { key: 'q', className: 'hj-preview-q' }, r.q) : null, h('span', { key: 'a' }, r.a)] : r))))
          : h(motion.p, { key: 'line', className: 'hj-preview-line', initial: { opacity: 0 }, animate: { opacity: 1 }, transition: MOTION.fast }, typeof g.rows[0] === 'object' && g.rows[0] ? g.rows[0].a : g.rows[0])))))
    }

    /** The dates that matter: soonest first, today in blue, a row opens the role's dossier. */
    function ScheduleView({ value, useCampaign }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const [dossier, setDossier] = React.useState(null)
      const rows = scheduleRows(data?.next, { days: value.days })
      if (!rows.length) return h('p', { className: 'hj-schedule-empty' }, 'Nothing has a date in this window.')
      return h('div', { className: 'hj-schedule' },
        rows.map((r) => h('button', {
          key: r.id, type: 'button', className: `hj-schedule-row${r.today ? ' is-today' : ''}${r.overdue ? ' is-late' : ''}`,
          onClick: () => setDossier({ id: r.app_id, title: roleName(r.app_id, data?.roles?.roles) }),
        },
          h('span', { className: 'hj-schedule-when' }, r.when),
          h('span', { className: 'hj-schedule-what' }, h('b', null, roleName(r.app_id, data?.roles?.roles)), r.step ? h('span', null, r.step) : null))),
        dossier ? h(DossierSheet, { id: dossier.id, title: dossier.title, onClose: () => setDossier(null) }) : null)
    }
// Plan 029 B3: the deck. What needs the person as a stack of cards they can swipe, with the action's effect behind
// it. The table entry and the local-choice store live in pages/views.js; everything here is a function, so the table can
// name the deck before this file runs.

    // ---- B3: the deck. What needs the person, as a stack you swipe, with the action's effect behind it. ----

    /** The primary answer of a consultation: the one marked primary, else the first. */
    function primaryAnswer(c) { const list = c?.answers ?? []; return list.find((a) => a.primary) ?? list[0] ?? null }
    /** The dismiss answer, when the card has one: the last answer that acts and is not the primary. */
    function dismissAnswer(c) {
      const first = primaryAnswer(c)
      const list = (c?.answers ?? []).filter((a) => a !== first && (a.reply || a.op?.name || a.open))
      return list.at(-1) ?? null
    }
    /** The cards the deck shows: today's consultations not answered and not put Later today, in their own order. */
    function deckCards(today, { sent = {}, choices = {}, day = todayKey() } = {}) {
      const list = Array.isArray(today?.consultations) ? today.consultations : []
      return list.filter((c) => c && c.id && !sent[c.id] && choices[viewKey('deck', c.id, day)] !== 'Later')
    }
    /** The rows of a SEND.md fields table: label and value only, no notes. */
    function sendRows(text) {
      const rows = []
      let inFields = false
      for (const line of String(text ?? '').split('\n')) {
        if (/^##\s+Fields/i.test(line)) { inFields = true; continue }
        if (!inFields) continue
        if (/^##\s/.test(line)) break
        const m = line.match(/^\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|/)
        if (!m) continue
        const label = m[1]
        const value = m[2].replace(/`/g, '').trim()
        if (!value || /^-+$/.test(label) || /^field$/i.test(label)) continue
        rows.push({ label, value })
      }
      return rows
    }
    /** What the card's action will do: CV, answers and message, values only, no sources and no reasons. */
    function previewRows(papers) {
      const by = Object.fromEntries((papers ?? []).map((p) => [p.name, p.text]))
      const fields = sendRows(by['SEND.md'])
      const pick = (re) => fields.find((r) => re.test(r.label))?.value ?? null
      const rows = []
      const cv = pick(/^cv$/i) ?? pick(/curriculum|resume/i)
      if (cv) rows.push({ label: 'CV', value: String(cv).split('/').pop() })
      const rtw = pick(/right to work|sponsor/i)
      if (rtw) rows.push({ label: 'Right to work', value: rtw })
      const start = pick(/start|notice/i)
      if (start) rows.push({ label: 'Start', value: start })
      const money = pick(/salary|pay|rate/i)
      if (money) rows.push({ label: 'Pay', value: money })
      const answers = String(by['answers.md'] ?? '').split('\n').filter((l) => /^\s*[-*]\s+\S/.test(l))
      if (answers.length) rows.push({ label: 'Answers', value: `${answers.length} ready` })
      const message = String(by['cover.md'] ?? '').replace(/^#.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim()
      if (message) rows.push({ label: 'Message', value: message.length > 90 ? `${message.slice(0, 88)}…` : message })
      return rows
    }
    /** The first line of a paper's text, for the preview's quiet fallback. */
    function previewNothing() { return [{ label: 'What goes out', value: 'Nothing is prepared yet.' }] }

    /** One card of the stack: kind, title, one line, when. No sources, no reasons. */
    function DeckCardBody({ c, motion: motionApi, whenStyle }) {
      const M = motionApi
      return h('div', { className: 'hj-card-body' },
        h('div', { className: 'hj-card-head' },
          h('span', { className: 'hj-dot', 'aria-hidden': 'true' }),
          h('span', { className: 'hj-card-kind' }, c.kind_label ?? c.kind ?? 'Hax'),
          c.when || c.due ? (M ? h(M.motion.span, { className: 'hj-card-when', style: whenStyle }, c.when ?? when(c.due)) : h('span', { className: 'hj-card-when' }, c.when ?? when(c.due))) : null),
        h('h4', { className: 'hj-card-title' }, c.title),
        c.why ? h('p', { className: 'hj-card-why' }, c.why) : null)
    }

    /** The preview under the stack: three or four rows of what the action sends. */
    function DeckPreview({ appId }) {
      const [state, setState] = React.useState({ loading: true, rows: [] })
      React.useEffect(() => {
        let live = true
        setState({ loading: true, rows: [] })
        globalThis.fetch(`/haxjobs/read?q=role&app=${encodeURIComponent(appId)}`, { headers: { accept: 'application/json' } })
          .then((r) => r.json())
          .then((b) => { if (!live) return; const rows = b.ok ? previewRows(b.data?.papers) : []; setState({ loading: false, rows: rows.length ? rows : previewNothing() }) })
          .catch(() => { if (live) setState({ loading: false, rows: previewNothing() }) })
        return () => { live = false }
      }, [appId])
      return h('div', { className: 'hj-deck-preview', role: 'status', 'aria-live': 'polite' },
        h('div', { className: 'hj-deck-preview-head' }, 'What this sends'),
        state.loading
          ? h(ViewWait, { text: 'Reading what would go out…' })
          : state.rows.map((r, i) => h('div', { className: 'hj-deck-row', key: i }, h('span', { className: 'hj-deck-k' }, r.label), h('span', { className: 'hj-deck-v' }, r.value))))
    }

    /** The deck itself. Reads today; Later lives in the one store; the op decides whether anything is sent. */
    function DeckView({ useCampaign, useViews }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const choices = useViews ? useViews((s) => s) : viewChoices.getSnapshot()
      const { motion, useMotionValue, useTransform, AnimatePresence } = motionLib()
      const [sent, setSent] = React.useState(() => loadSent())
      const [ops, setOps] = React.useState(() => loadOps())
      const [busy, setBusy] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [dossier, setDossier] = React.useState(null)
      const [preview, setPreview] = React.useState(null)
      const [total, setTotal] = React.useState(null)
      const [left, setLeft] = React.useState(0)
      const [receipt, setReceipt] = React.useState(null)
      const [dir, setDir] = React.useState(1)
      const timer = React.useRef(null)
      const today = data.today
      const day = todayKey()
      const cards = deckCards(today, { sent, choices, day })
      React.useEffect(() => { if (total === null && today) setTotal(deckCards(today, { sent: {}, choices: {}, day }).length) }, [today])
      React.useEffect(() => () => clearTimeout(timer.current), [])
      const x = useMotionValue(0)
      const rotate = useTransform(x, [-220, 220], [-8, 8])
      const right = useTransform(x, [20, 110], [0, 1])
      const leftWord = useTransform(x, [-110, -20], [1, 0])
      const whenFade = useTransform(x, [-60, -12, 0, 12, 60], [0, 0, 1, 0, 0])
      const top = cards[0] ?? null
      const primary = top ? primaryAnswer(top) : null
      const dismiss = top ? dismissAnswer(top) : null
      if (!today) return h('div', { className: 'hj-wait' }, h(ViewWait, { text: 'Reading what needs you…' }))

      const finish = (c, a) => {
        if (a?.open) { setDossier({ id: c.app_id, title: c.title, focus: a.open }); return }
        setBusy(c.id); setError(null)
        const done = (undo) => {
          setSent(markSent(c.id)); setLeft((n) => n + 1)
          setReceipt({ id: c.id, title: c.title, label: a.label, at: new Date(), undo: undo ?? null })
          setBusy(null); refresh()
        }
        if (a?.op?.name) {
          callOp({ op: a.op.name, app_id: a.op.app_id ?? c.app_id }).then((out) => {
            if (out.kind === 'task') setOps(keepOp(c.id, { kind: 'task', op: a.op.name, app_id: a.op.app_id ?? c.app_id, sessionId: out.sessionId, title: out.title, result: out.result, card: c }))
            else { const next = keepOp(c.id, { kind: 'instant', op: a.op.name, app_id: a.op.app_id ?? c.app_id, said: out.said, undo: out.undo, card: c }); setOps(next) }
            done(out.undo)
          }).catch((e) => { setError(`${a.label} did not go through: ${String(e?.message ?? e)}`); setBusy(null); x.set(0) })
          return
        }
        if (!a?.reply) { setBusy(null); x.set(0); return }
        postAnswer(homeId() || undefined, a.reply).then(() => done(null)).catch((e) => { setError(String(e?.message ?? e)); setBusy(null); x.set(0) })
      }
      const doPrimary = () => { if (top && primary && !busy) { setDir(1); finish(top, primary) } }
      const doLater = () => {
        if (!top || busy) return
        setDir(-1)
        setViewChoice('deck', top.id, 'Later', { day }); setLeft((n) => n + 1)
        setReceipt({ id: top.id, title: top.title, label: 'Later', at: new Date(), undo: null })
        x.set(0)
      }
      const doDismiss = () => { if (top && dismiss && !busy) { setDir(-1); finish(top, dismiss) } }
      const undo = async () => {
        if (!receipt?.undo) return
        const o = ops[receipt.id]
        setBusy(receipt.id)
        try {
          await callOp({ op: receipt.undo, app_id: o?.app_id })
          setOps(keepOp(receipt.id, null)); setSent(unmarkSent(receipt.id)); setLeft((n) => Math.max(0, n - 1))
          setReceipt(null); refresh()
        } catch (e) { setError(String(e?.message ?? e)) } finally { setBusy(null) }
      }
      const startPreview = () => {
        clearTimeout(timer.current)
        timer.current = setTimeout(() => setPreview(top?.id ?? null), 400)
      }
      const stopPreview = () => { clearTimeout(timer.current); setPreview(null) }
      const onKey = (e) => {
        const tag = e.target?.tagName ?? ''
        if (/^(INPUT|TEXTAREA|BUTTON|A|SELECT)$/.test(tag) || e.target?.isContentEditable) return
        if (e.key === 'ArrowRight') { e.preventDefault(); doPrimary() }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); doLater() }
        else if (e.key === 'ArrowDown') { e.preventDefault(); if (dismiss) doDismiss() }
        else if (e.key === 'Enter') { e.preventDefault(); if (top) setDossier({ id: top.app_id, title: top.title }) }
        else return
      }
      const shown = total === null ? Math.min(left + 1, 4) : Math.min(left + 1, total)
      if (!cards.length) {
        return h('div', { className: 'hj-deck-empty' },
          receipt ? h('div', { className: 'hj-receipt-line' }, h('span', { className: 'hj-receipt-tick' }, '✓'), h('span', null, receipt.label === 'Later' ? `Later: ${receipt.title}` : `${receipt.label}: ${receipt.title}`), h('span', { className: 'hj-receipt-time' }, receipt.at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })), receipt.undo ? h('button', { type: 'button', className: 'hx-link', onClick: undo, disabled: busy === receipt.id }, 'Undo') : null) : null,
          h('p', null, 'Nothing needs you.'))
      }
      return h('div', { className: 'hj-deck', tabIndex: 0, onKeyDown: onKey, 'aria-label': `${cards.length} things need you`, role: 'group' },
        receipt ? h('div', { className: 'hj-receipt-line' }, h('span', { className: 'hj-receipt-tick' }, '✓'), h('span', null, receipt.label === 'Later' ? `Later: ${receipt.title}` : `${receipt.label}: ${receipt.title}`), h('span', { className: 'hj-receipt-time' }, receipt.at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })), receipt.undo ? h('button', { type: 'button', className: 'hx-link', onClick: undo, disabled: busy === receipt.id }, 'Undo') : null) : null,
        h('div', { className: 'hj-deck-stack', onMouseEnter: startPreview, onMouseLeave: stopPreview, onFocus: startPreview, onBlur: stopPreview },
          h(AnimatePresence, { initial: false },
            cards.slice(0, 3).map((c, i) => {
              const isTop = i === 0
              return h(motion.div, {
                key: c.id,
                className: `hj-card${isTop ? ' hj-card-top' : ''}`,
                style: isTop ? { x, rotate } : undefined,
                initial: isTop ? false : { opacity: 0, y: 8, scale: 0.97 },
                animate: { opacity: 1 - i * 0.14, y: i * 10, scale: 1 - i * 0.03 },
                exit: { x: dir * 420, opacity: 0, transition: { duration: 0.22, ease: MOTION.ease } },
                transition: MOTION.enter,
                drag: isTop ? 'x' : false,
                dragConstraints: { left: 0, right: 0 },
                dragElastic: 0.6,
                dragSnapToOrigin: true,
                onDragEnd: isTop ? (_e, info) => {
                  const far = Math.abs(info.offset.x) > 100 || Math.abs(info.velocity.x) > 500
                  if (!far) return
                  if (info.offset.x > 0) doPrimary(); else doLater()
                } : undefined,
                'aria-hidden': isTop ? undefined : 'true',
              },
                isTop ? h(motion.span, { className: 'hj-swipe-right', style: { opacity: right }, 'aria-hidden': 'true' }, primary?.label ?? 'Go ahead') : null,
                isTop ? h(motion.span, { className: 'hj-swipe-left', style: { opacity: leftWord }, 'aria-hidden': 'true' }, 'Later') : null,
                h(DeckCardBody, { c, motion: isTop ? { motion } : null, whenStyle: isTop ? { opacity: whenFade } : undefined }))
            }))),
        h('div', { className: 'hj-deck-actions' },
          primary ? h('button', { type: 'button', className: 'hx-btn hx-primary', disabled: Boolean(busy), onClick: doPrimary }, primary.label) : null,
          h('button', { type: 'button', className: 'hx-btn', disabled: Boolean(busy), onClick: doLater }, 'Later'),
          dismiss ? h('button', { type: 'button', className: 'hx-btn hx-quiet', disabled: Boolean(busy), onClick: doDismiss }, dismiss.label) : (top ? h('button', { type: 'button', className: 'hx-btn hx-quiet', onClick: () => setDossier({ id: top.app_id, title: top.title }) }, 'Open it') : null)),
        error ? h('p', { className: 'hj-err', role: 'alert' }, error) : null,
        h('div', { className: 'hj-deck-foot' },
          h('span', { className: 'hj-deck-count' }, `${shown} of ${total ?? cards.length + left}`),
          h('span', { className: 'hj-deck-keys' }, '← later · → send · ↓ not this one · Enter opens it')),
        preview && top && preview === top.id ? h(DeckPreview, { appId: top.app_id }) : null,
        dossier ? h(DossierSheet, { id: dossier.id, title: dossier.title, focus: dossier.focus, onClose: () => setDossier(null) }) : null)
    }


    return {
      inject: ['slots', 'layout', 'locale'],
      shape,
      openChat: () => toChat(),
      openCanvas: (item) => openCanvas(item),
      apply(ctx) {
        try {
          toChat = () => ctx.layout.selectPanel(null)
          const select = (key, { drawer = false } = {}) => {
            ctx.layout.selectPanel(key)
            if (drawer) ctx.layout.toggleSidebar()
          }
          const system = createStore([])
          const syncSystem = () => system.set(systemEntries(ctx.slots.entriesOfSlot('sidebar.panellist')))
          ctx.effect(() => ctx.slots.subscribe('sidebar.panellist', syncSystem))
          ctx.effect(() => ctx.locale.subscribe(syncSystem))
          syncSystem()

          ctx.effect(() => ctx.locale.register(NS, { en: { 'column.label': 'Views' } }))

          ctx.effect(() => ctx.slots.inject('sidebar', () => ctx.slots.register({
            name: 'sidebar',
            locale: NS,
            // The only occupant of the frame's sidebar seat (DSH's sidebar is not in the bundle, Plan 018), so no priority.
            children: {
              'sidebar.settings': { kind: 'single', scope: 'root' },
            },
            inject: () => ({ select, toChat, toggle: () => ctx.layout.toggleSidebar(), newTask, openChat, openHome, newHome, hooks: { campaign, system, theme: themeStore, motion: motionStore, skin: skinStore } }),
          }, Rail)))

          // 017b S5: Running is its own page, with a session-scoped seat each lane renders in.
          let sessionService = null
          if (typeof ctx.inject === 'function') {
            ctx.inject(['sessions'], (c4) => {
              sessionService = c4.sessions
              sessionList = c4.sessions?.list ?? null
              // 017g S1: once the home chat has had its first turn, it is renamed Today, once (a later rename stands).
              const named = new Set()
              const nameHome = () => {
                const id = homeId()
                const s = id ? sessionList?.getSnapshot()?.byId?.[id] : null
                if (!s || s.blank || named.has(id)) return
                named.add(id)
                if (s.title === 'Today') return
                Promise.resolve(sessionService?.using?.(id, { source: 'haxjobsHome' }, (ref) => ref.binding.session.rename('Today')))
                  .catch((error) => console.warn('haxjobs-shell: could not name the home chat', error))
              }
              const stop = sessionList?.subscribe?.(nameHome)
              nameHome()
              return () => { stop?.(); sessionService = null; sessionList = null }
            })
          }
          const retain = (id) => {
            if (!sessionService) throw new Error('haxjobs-shell: the session service is not ready')
            return sessionService.retain(id, { source: 'haxjobsLane' })
          }
          ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
            name: 'main', key: KEY('running'), locale: NS,
            children: { 'haxjobs.lane': { kind: 'single', scope: 'session' } },
            inject: () => ({ retain, openChat, select, hooks: { campaign, theme: themeStore } }),
          }, WatchPage)))
          ctx.effect(() => ctx.slots.inject('haxjobs.lane', () => ctx.slots.register({
            name: 'haxjobs.lane', locale: NS,
            inject: () => ({ propose, hooks: { proposals } }),
          }, WatchTask)))

          // Plan 018 slice 4: the composer bar lives in HaxJobs' own conversation plugin (haxjobs-conversation). With no
          // chat open, its first message comes here as one haxjobs:start-chat event; the app starts the home chat
          // through /haxjobs/answer (its workspace, its permission, the model) and opens it.
          ctx.effect(() => listenStartChat())

          // 017j: the conversation is the app's own. Styles once, the window's icon, then the seats.
          ensureConversationStyle()
          setFavicon()
          // B5: the live strip in the composer dock, and the checklist where the todo_write call is (inside the turn's
          // process group, so a reader who opens it sees the steps next to the work).
          ctx.effect(() => ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
            name: 'conversation.composer.dock', id: 'haxjobs-task', order: 20, locale: NS,
          }, TaskDock)))
          ctx.effect(() => ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
            name: 'tool.call.toolview', key: 'todo_write', locale: NS,
          }, TodoToolRow)))
          // S3: every hj tool in a chat reads as one line in the person's words (DSH keeps the call tree and Inspect).
          for (const tool of Object.keys(HJ_WORDS)) {
            ctx.effect(() => ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
              name: 'tool.call.toolview', key: `mcp__hj__${tool}`, locale: NS,
              inject: () => ({ hooks: { theme: themeStore } }),
            }, HjToolRow)))
          }
          // B5: Hax's to-do list as a live checklist under the turn it belongs to, and folding when it ends.
          ctx.effect(() => ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
            name: 'conversation.chat.turnTail', id: 'haxjobs-task', order: 40, locale: NS,
          }, TaskChecklist)))
          // S4: the receipt under each turn that changed the search.
          ctx.effect(() => ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
            name: 'conversation.chat.turnTail', id: 'haxjobs-receipt', order: 50, locale: NS,
            inject: () => ({ hooks: { theme: themeStore } }),
          }, Receipt)))
          // B2: live objects in Hax's reply, one loop over the view table. A layer that draws its own node replaces
          // the code block for its language; one that parses nothing (or throws) returns the code block unchanged.
          for (const lang of Object.keys(VIEW_TABLE)) {
            ctx.effect(() => ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({
              name: 'conversation.chat.markdown.fence', id: `haxjobs-view-${lang}`, key: lang, locale: NS,
              inject: (sessionId) => ({ sessionId, hooks: { theme: themeStore, campaign, motion: motionStore, views: viewChoices } }),
            }, ViewLayer)))
          }
          // S2: Hax in the empty chat. The fork's hero draws this seat as its whole headline (Plan 018 slice 4).
          ctx.effect(() => ctx.slots.inject('conversation.hero.brand.mark', () => ctx.slots.register({
            name: 'conversation.hero.brand.mark', locale: NS,
            inject: () => ({ hooks: { campaign } }),
          }, HeroMark)))

          // 017g S2: the canvas, a tab type of DSH's right panel; Files, Browser and the rest stay beside it.
          if (typeof ctx.inject === 'function') {
            ctx.inject(['sidebarRightTabs'], (c4) => c4.sidebarRightTabs?.register?.({ id: CANVAS, kind: CANVAS, multiple: false, title: () => 'Papers' }))
            ctx.inject(['sidebarRight'], (c5) => { rightPanel = c5.sidebarRight ?? null; return () => { rightPanel = null } })
          }
          ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
            name: 'sidebar.right.pane.tab', key: CANVAS, locale: NS,
            inject: () => ({ step: stepCanvas, returnFocus, hooks: { canvas } }),
          }, Canvas)))

          // Plan 029 C1: Roles and People from the new sidebar (their pages fill in C2).
          for (const [id, View] of [['roles', RolesPage], ['people', PeoplePage]]) {
            ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
              name: 'main', key: KEY(id), locale: NS,
              inject: () => ({ select, hooks: { campaign, theme: themeStore } }),
            }, View)))
          }
          // Plan 016 S2: setup and onboarding, a page of its own while onboarding.json is not done. It is the first thing
          // a new person sees, and the only thing they need: each answer is an op, and the page re-reads the same view.
          ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
            name: 'main', key: KEY('onboarding'), locale: NS,
            inject: () => ({ select, reload: refresh, openChat, openHome, hooks: { campaign, theme: themeStore, motion: motionStore } }),
          }, OnboardingPage)))
          // 017i: the four places the rail opens. Today, Your search, You, Plan.
          for (const [id, ViewPage] of [['today', TodayPage], ['search', SearchView], ['you', YouProfilePage], ['plan', PlanView]]) {
            ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
              name: 'main', key: KEY(id), locale: NS,
              // 017k: Today shows a running operation's steps in a session-scoped seat of its own.
              ...(id === 'today' ? { children: { 'haxjobs.oplane': { kind: 'single', scope: 'session' } } } : {}),
              inject: () => ({ select, reload: refresh, openChat, ...(id === 'today' ? { retain } : {}), hooks: { campaign, theme: themeStore, motion: motionStore, skin: skinStore } }),
            }, ViewPage)))
          }
          ctx.effect(() => ctx.slots.inject('haxjobs.oplane', () => ctx.slots.register({ name: 'haxjobs.oplane', locale: NS }, OpSteps)))

          // The app's workspace (the campaign folder; the sandbox copy in HaxjobsDev), so a chat started here runs in it. Added once, after the
          // workspace list has loaded (an empty list may only mean not loaded yet; after 3 s it is taken as empty).
          const workspacePath = config().workspace
          if (workspacePath && typeof ctx.inject === 'function') {
            ctx.inject(['workspaces'], (c2) => {
              workspaceService = c2.workspaces
              let done = false
              const ensure = (force = false) => {
                if (done) return
                const items = c2.workspaces.list.getSnapshot()?.items ?? []
                if (appWorkspace(items, workspacePath)) { done = true; return }
                if (!items.length && !force) return
                done = true
                Promise.resolve(c2.workspaces.create({ path: workspacePath })).catch((error) => {
                  console.warn('haxjobs-shell: could not add the workspace', error)
                })
              }
              const stop = c2.workspaces.list.subscribe(() => ensure())
              const timer = setTimeout(() => ensure(true), 3000)
              timer?.unref?.()
              ensure()
              return () => { done = true; stop?.(); clearTimeout(timer); workspaceService = null }
            })
          }
          // 017b S3: starting and opening chats goes through the workspace navigation service.
          if (typeof ctx.inject === 'function') {
            ctx.inject(['uiWorkspace'], (c3) => { navigation = c3.uiWorkspace; return () => { navigation = null } })
          }

          // Plan 016: a person whose setup is not done opens on the setup page, not in a chat. The read is what decides,
          // so it comes before either; everything else opens the day's chat as before (Plan 029 C1).
          const start = async () => {
            try { await refresh() } catch {}
            const view = campaign.getSnapshot()?.onboarding
            if (view && view.state && view.state !== 'done') {
              try { ctx.layout.selectPanel(KEY('onboarding')) } catch (error) { console.warn('haxjobs-shell: could not open setup', error) }
              return
            }
            open()
          }
          // Plan 029 C1: open the day's chat at start (the old Today page is gone, and the home chat with it).
          let tries = 100
          const open = () => {
            let ok = false
            try { ok = openHome() } catch (error) { console.warn('haxjobs-shell: could not open the home chat', error) }
            if (ok) { setTimeout(() => { try { ctx.layout.selectPanel(null) } catch {} }, 60); return }
            if (--tries > 0) setTimeout(open, 100)
            else {
              const missing = { navigation: !navigation, workspace: !appWorkspaceId(), sessions: !sessionList,
                sessionsPhase: sessionList?.getSnapshot()?.phase, workspacesPhase: workspaceService?.list?.getSnapshot()?.phase }
              console.warn('haxjobs-shell: the home chat was not ready; showing the chat ' + JSON.stringify(missing))
              try { ctx.layout.selectPanel(null) } catch {}
            }
          }
          setTimeout(start, 0)
        } catch (error) {
          console.error('haxjobs-shell: apply failed', error)
          throw error
        }
      },
    }
  },
})
