// Offscreen Canvas2D readback optimization and Three.js mip-bias (uTexLod) ShaderChunk hooks.

import { MAP_LOD_BIAS } from "../config/CityConstants.js";

const PATCHED_SHADER_CHUNKS = [
  "alphamap_fragment", "aomap_fragment", "emissivemap_fragment",
  "roughnessmap_fragment", "metalnessmap_fragment", "normal_fragment_maps",
  "bumpmap_pars_fragment", "lightmap_fragment", "specularmap_fragment",
  "map_particle_fragment"
];

export class ShaderPatcher {
  constructor() {
    this.uTexLod = { value: 1 };
    this.texCompileOwn = new WeakMap();
    this.hasDerivatives = false;
    this.installed = false;
  }

  // Texture baking reads the same canvas more than once. Without this, each
  // readback warns and the browser copies the bitmap off the GPU first.
  installCanvasReadbackHint(CanvasProto = typeof HTMLCanvasElement !== "undefined" ? HTMLCanvasElement.prototype : null) {
    if (!CanvasProto) return;
    const orig = CanvasProto.getContext;
    if (orig && !orig.willRead) {
      const patched = function (type, attrs) {
        if (type === "2d" && !this.isConnected) {
          const next = attrs ? Object.assign({}, attrs) : {};
          if (next.willReadFrequently == null) next.willReadFrequently = true;
          return orig.call(this, type, next);
        }
        return orig.call(this, type, attrs);
      };
      patched.willRead = 1;
      CanvasProto.getContext = patched;
    }
  }

  lodBiasExpr(uv) {
    if (!this.hasDerivatives) return "uTexLod";
    return "(" + MAP_LOD_BIAS.toFixed(1)
      + " * smoothstep(4.0, 14.0, 1.0 / max(length(dFdx(" + uv + ")) + length(dFdy(" + uv + ")), 0.00001)) + uTexLod)";
  }

  injectTexLod(shader) {
    if (!shader || !shader.fragmentShader || !shader.uniforms) return;
    shader.uniforms.uTexLod = this.uTexLod;
    if (shader.fragmentShader.indexOf("uniform float uTexLod") < 0) {
      shader.fragmentShader = "uniform float uTexLod;\n" + shader.fragmentShader;
    }
  }

  installThreeHooks(THREE, renderer) {
    this.hasDerivatives = !!(renderer && renderer.capabilities && renderer.capabilities.isWebGL2);
    if (this.installed || !THREE) return;
    this.installed = true;
    if (THREE.__kwcHooksInstalled) return;
    THREE.__kwcHooksInstalled = true;

    const patcher = this;
    const texCompileOwn = this.texCompileOwn;
    function injectTexLodOnly(shader) {
      patcher.injectTexLod(shader);
    }
    injectTexLodOnly._texWrapped = 1;

    if (THREE.Material && THREE.Material.prototype) {
      Object.defineProperty(THREE.Material.prototype, "onBeforeCompile", {
        configurable: true,
        enumerable: true,
        get: function () {
          return texCompileOwn.get(this) || injectTexLodOnly;
        },
        set: function (fn) {
          if (fn && fn._texWrapped) {
            texCompileOwn.set(this, fn);
            return;
          }
          const user = fn;
          function wrapped(shader, r) {
            if (user) user.call(this, shader, r);
            patcher.injectTexLod(shader);
          }
          wrapped._texWrapped = 1;
          texCompileOwn.set(this, wrapped);
          const keyFn = this.customProgramCacheKey;
          if (keyFn && !keyFn._texKeyed) {
            function keyed() {
              return String(keyFn.call(this)) + "\n" + (user ? user.toString() : "");
            }
            keyed._texKeyed = 1;
            this.customProgramCacheKey = keyed;
          }
        }
      });
    }

    if (THREE.ShaderChunk) {
      THREE.ShaderChunk.map_fragment = [
        "#ifdef USE_MAP",
        "\tvec4 texelColor = texture2D( map, vUv, " + this.lodBiasExpr("vUv") + " );",
        "\ttexelColor = mapTexelToLinear( texelColor );",
        "\tdiffuseColor *= texelColor;",
        "#endif"
      ].join("\n");

      for (let i = 0; i < PATCHED_SHADER_CHUNKS.length; i++) {
        const name = PATCHED_SHADER_CHUNKS[i];
        const src = THREE.ShaderChunk[name];
        if (!src || src.indexOf("uTexLod") >= 0) continue;
        THREE.ShaderChunk[name] = src.replace(
          /texture2D\s*\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*,\s*([^;]+?)\s*\)/g,
          (hit, sampler, uv) => {
            if (uv.indexOf(",") >= 0) return hit;
            return "texture2D( " + sampler + ", " + uv + ", uTexLod )";
          }
        );
      }
    }
  }
}
