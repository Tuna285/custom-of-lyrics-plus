// components/KawarpBackground.js
// Self-contained WebGL2 Float16 + Dual Kawase + Bicubic Domain Warp background engine
// Adapted from Kawarp Animated Background (kawarp-lucid.js) for Lyrics Plus.

(() => {
    const ALBUM_SIZE = 256;

    const VERTEX_SHADER = `
      attribute vec2 a_position;
      attribute vec2 a_texCoord;
      varying vec2 v_texCoord;
      void main() {
        gl_Position = vec4(a_position, 0.0, 1.0);
        v_texCoord = a_texCoord;
      }
    `;

    const BLEND_SHADER = `
      precision highp float;
      uniform sampler2D u_texture1;
      uniform sampler2D u_texture2;
      uniform float u_blend;
      varying vec2 v_texCoord;

      void main() {
        vec4 color1 = texture2D(u_texture1, v_texCoord);
        vec4 color2 = texture2D(u_texture2, v_texCoord);
        gl_FragColor = mix(color1, color2, u_blend);
      }
    `;

    const DUAL_DOWNSAMPLE_SHADER = `
      precision highp float;
      uniform sampler2D u_texture;
      uniform vec2 u_halfpixel;
      uniform float u_offset;
      varying vec2 v_texCoord;

      void main() {
        vec2 off = u_halfpixel * u_offset;
        vec4 sum = texture2D(u_texture, v_texCoord) * 4.0;
        sum += texture2D(u_texture, v_texCoord - off);
        sum += texture2D(u_texture, v_texCoord + off);
        sum += texture2D(u_texture, v_texCoord + vec2(off.x, -off.y));
        sum += texture2D(u_texture, v_texCoord - vec2(off.x, -off.y));
        gl_FragColor = sum / 8.0;
      }
    `;

    const DUAL_UPSAMPLE_SHADER = `
      precision highp float;
      uniform sampler2D u_texture;
      uniform vec2 u_halfpixel;
      uniform float u_offset;
      varying vec2 v_texCoord;

      void main() {
        vec2 off = u_halfpixel * u_offset;
        vec4 sum = texture2D(u_texture, v_texCoord + vec2(-off.x * 2.0, 0.0));
        sum += texture2D(u_texture, v_texCoord + vec2(-off.x, off.y)) * 2.0;
        sum += texture2D(u_texture, v_texCoord + vec2(0.0, off.y * 2.0));
        sum += texture2D(u_texture, v_texCoord + vec2(off.x, off.y)) * 2.0;
        sum += texture2D(u_texture, v_texCoord + vec2(off.x * 2.0, 0.0));
        sum += texture2D(u_texture, v_texCoord + vec2(off.x, -off.y)) * 2.0;
        sum += texture2D(u_texture, v_texCoord + vec2(0.0, -off.y * 2.0));
        sum += texture2D(u_texture, v_texCoord + vec2(-off.x, -off.y)) * 2.0;
        gl_FragColor = sum / 12.0;
      }
    `;

    const LIQUID_OUTPUT_SHADER = `
      precision highp float;
      uniform sampler2D u_texture;
      uniform float u_time;
      uniform float u_intensity;
      uniform float u_aspect;
      uniform float u_scale;
      uniform float u_saturation;
      uniform float u_brightness;
      uniform float u_contrast;
      uniform float u_dithering;
      uniform vec2 u_resolution;
      varying vec2 v_texCoord;

      vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
      vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
      vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

      float snoise(vec2 v) {
        const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                            -0.577350269189626, 0.024390243902439);
        vec2 i  = floor(v + dot(v, C.yy));
        vec2 x0 = v - i + dot(i, C.xx);
        vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec4 x12 = x0.xyxy + C.xxzz;
        x12.xy -= i1;
        i = mod289(i);
        vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
        vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
        m = m * m;
        m = m * m;
        vec3 x = 2.0 * fract(p * C.www) - 1.0;
        vec3 h = abs(x) - 0.5;
        vec3 ox = floor(x + 0.5);
        vec3 a0 = x - ox;
        m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
        vec3 g;
        g.x = a0.x * x0.x + h.x * x0.y;
        g.yz = a0.yz * x12.xz + h.yz * x12.yw;
        return 130.0 * dot(m, g);
      }

      vec3 sampleBicubic(sampler2D tex, vec2 uv) {
        uv = clamp(uv, 0.004, 0.996);
        vec2 tc = uv * 256.0 - 0.5;
        vec2 f = fract(tc);
        tc -= f;
        vec2 f2 = f * f;
        vec2 f3 = f2 * f;

        vec2 w0 = (1.0 / 6.0) * (-f3 + 3.0 * f2 - 3.0 * f + 1.0);
        vec2 w1 = (1.0 / 6.0) * (3.0 * f3 - 6.0 * f2 + 4.0);
        vec2 w2 = (1.0 / 6.0) * (-3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0);
        vec2 w3 = (1.0 / 6.0) * f3;

        vec2 s0 = w0 + w1;
        vec2 s1 = w2 + w3;
        vec2 f0 = w1 / max(s0, 1e-5);
        vec2 f1 = w3 / max(s1, 1e-5);

        vec2 t0 = (tc - 0.5 + f0) / 256.0;
        vec2 t1 = (tc + 1.5 + f1) / 256.0;

        vec3 c00 = texture2D(tex, vec2(t0.x, t0.y)).rgb;
        vec3 c10 = texture2D(tex, vec2(t1.x, t0.y)).rgb;
        vec3 c01 = texture2D(tex, vec2(t0.x, t1.y)).rgb;
        vec3 c11 = texture2D(tex, vec2(t1.x, t1.y)).rgb;
        return (c00 * s0.x + c10 * s1.x) * s0.y + (c01 * s0.x + c11 * s1.x) * s1.y;
      }

      float ign(vec2 pos, float frame) {
        vec2 p = pos + fract(frame) * vec2(5.588238, 5.588238);
        return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
      }

      void main() {
        vec2 baseUV = (v_texCoord - 0.5) / max(u_scale, 0.01) + 0.5;
        vec2 center = baseUV - 0.5;
        vec2 noisePos = vec2(center.x * u_aspect, center.y);
        float t = u_time * 0.06;

        float radialWeight = 1.0 - smoothstep(0.0, 0.85, length(center));

        vec2 q = vec2(
          snoise(noisePos * 0.38 + vec2(t, t * 0.72)),
          snoise(noisePos * 0.38 + vec2(-t * 0.80, t * 0.54) + vec2(50.0, 50.0))
        );
        vec2 r = vec2(
          snoise(noisePos * 0.92 + q * 0.45 + vec2(t * 1.15, -t * 0.95) + vec2(100.0, 0.0)),
          snoise(noisePos * 0.92 + q * 0.45 + vec2(-t * 0.95, t * 1.08) + vec2(0.0, 100.0))
        );

        vec2 warp = (q * 0.65 + r * 0.35) * radialWeight;
        vec2 warpedUV = clamp(baseUV + warp * (u_intensity * 0.85), 0.0, 1.0);

        vec3 rgb = sampleBicubic(u_texture, warpedUV);

        float baseLuma = dot(rgb, vec3(0.299, 0.587, 0.114));
        float darkMask = 1.0 - smoothstep(0.0, 0.5, baseLuma);
        rgb = mix(rgb, vec3(0.157, 0.157, 0.235), darkMask * 0.15);

        vec2 vigCenter = v_texCoord - 0.5;
        rgb *= 1.0 - dot(vigCenter, vigCenter) * 0.3;

        float gray = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
        rgb = mix(vec3(gray), rgb, u_saturation);

        rgb = (rgb - 0.5) * u_contrast + 0.5;
        rgb *= u_brightness;
        rgb = clamp(rgb, 0.0, 1.0);

        vec2 pixelPos = floor(v_texCoord * u_resolution);
        float n1 = ign(pixelPos, floor(u_time * 60.0));
        float n2 = ign(pixelPos + vec2(17.0, 31.0), floor(u_time * 60.0));
        rgb += ((n1 + n2) - 1.0) * u_dithering;

        gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), 1.0);
      }
    `;

    class KawarpEngine {
        constructor(canvas, options = {}) {
            this.canvas = canvas;
            const contextAttributes = {
                alpha: true,
                antialias: false,
                depth: false,
                stencil: false,
                preserveDrawingBuffer: false,
                powerPreference: "high-performance",
            };
            const gl2 = canvas.getContext("webgl2", contextAttributes);
            const gl = gl2 || canvas.getContext("webgl", contextAttributes);
            if (!gl) throw new Error("WebGL not supported");

            this.gl = gl;
            this.gl2 = gl2;
            this.halfFloatExt = gl.getExtension("OES_texture_half_float");
            this.halfFloatLinearExt = gl.getExtension("OES_texture_half_float_linear");
            this.halfFloatRenderTargets = false;
            if (gl2) {
                const f32 = !!gl2.getExtension("EXT_color_buffer_float");
                this.halfFloatRenderTargets = f32 || !!gl2.getExtension("EXT_color_buffer_half_float");
                try {
                    if ("drawingBufferColorSpace" in gl2) {
                        gl2.drawingBufferColorSpace = "srgb";
                    }
                } catch (_) {}
            }

            this.applyDrawingBufferPrecision();

            this._warpIntensity = options.warpIntensity ?? 0.5;
            this._blurPasses = options.blurPasses ?? 10;
            this._animationSpeed = options.animationSpeed ?? 1.0;
            this._targetAnimationSpeed = this._animationSpeed;
            this._transitionDuration = options.transitionDuration ?? 1000;
            this._saturation = options.saturation ?? 1.5;
            this._brightness = options.brightness ?? 0.45;
            this._contrast = options.contrast ?? 1.0;
            this._dithering = options.dithering ?? 0.0045;
            this._scale = options.scale ?? 1.0;

            this.hasImage = false;
            this.isPlaying = false;
            this.disposed = false;
            this.isTransitioning = false;
            this.transitionStartTime = 0;
            this.animationId = null;
            this.lastFrameTime = 0;
            this.accumulatedTime = 0;

            this.blendProgram = this.createProgram(VERTEX_SHADER, BLEND_SHADER);
            this.downProgram = this.createProgram(VERTEX_SHADER, DUAL_DOWNSAMPLE_SHADER);
            this.upProgram = this.createProgram(VERTEX_SHADER, DUAL_UPSAMPLE_SHADER);
            this.outputProgram = this.createProgram(VERTEX_SHADER, LIQUID_OUTPUT_SHADER);

            this.attribs = {
                position: gl.getAttribLocation(this.outputProgram, "a_position"),
                texCoord: gl.getAttribLocation(this.outputProgram, "a_texCoord"),
            };

            this.uniforms = {
                blend: {
                    texture1: gl.getUniformLocation(this.blendProgram, "u_texture1"),
                    texture2: gl.getUniformLocation(this.blendProgram, "u_texture2"),
                    blend: gl.getUniformLocation(this.blendProgram, "u_blend"),
                },
                down: {
                    texture: gl.getUniformLocation(this.downProgram, "u_texture"),
                    halfpixel: gl.getUniformLocation(this.downProgram, "u_halfpixel"),
                    offset: gl.getUniformLocation(this.downProgram, "u_offset"),
                },
                up: {
                    texture: gl.getUniformLocation(this.upProgram, "u_texture"),
                    halfpixel: gl.getUniformLocation(this.upProgram, "u_halfpixel"),
                    offset: gl.getUniformLocation(this.upProgram, "u_offset"),
                },
                output: {
                    texture: gl.getUniformLocation(this.outputProgram, "u_texture"),
                    time: gl.getUniformLocation(this.outputProgram, "u_time"),
                    intensity: gl.getUniformLocation(this.outputProgram, "u_intensity"),
                    aspect: gl.getUniformLocation(this.outputProgram, "u_aspect"),
                    scale: gl.getUniformLocation(this.outputProgram, "u_scale"),
                    saturation: gl.getUniformLocation(this.outputProgram, "u_saturation"),
                    brightness: gl.getUniformLocation(this.outputProgram, "u_brightness"),
                    contrast: gl.getUniformLocation(this.outputProgram, "u_contrast"),
                    dithering: gl.getUniformLocation(this.outputProgram, "u_dithering"),
                    resolution: gl.getUniformLocation(this.outputProgram, "u_resolution"),
                },
            };

            this.positionBuffer = this.createBuffer(new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]));
            this.texCoordBuffer = this.createBuffer(new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]));

            this.sourceTexture = this.createTexture();
            this.currentAlbumFBO = this.createFramebuffer(ALBUM_SIZE, ALBUM_SIZE, true);
            this.nextAlbumFBO = this.createFramebuffer(ALBUM_SIZE, ALBUM_SIZE, true);
            this.blendFBO = this.createFramebuffer(ALBUM_SIZE, ALBUM_SIZE, true);

            this.blurMips = [
                this.createFramebuffer(256, 256, true),
                this.createFramebuffer(128, 128, true),
                this.createFramebuffer(64, 64, true),
                this.createFramebuffer(32, 32, true),
                this.createFramebuffer(16, 16, true),
            ];

            this.renderLoop = this.renderLoop.bind(this);
        }

        applyDrawingBufferPrecision() {
            if (!this.gl2 || typeof this.gl2.drawingBufferStorage !== "function") return;
            try {
                const w = Math.max(1, this.canvas.width || 640);
                const h = Math.max(1, this.canvas.height || 360);
                this.gl2.drawingBufferStorage(this.gl2.RENDERBUFFER, this.gl2.RGBA16F, w, h);
            } catch (_) {}
        }

        setOptions(options = {}) {
            if (options.warpIntensity !== undefined) this._warpIntensity = Math.max(0, Math.min(1, options.warpIntensity));
            if (options.blurPasses !== undefined) {
                const nv = Math.max(0, Math.min(40, Math.floor(options.blurPasses)));
                if (nv !== this._blurPasses) {
                    this._blurPasses = nv;
                    if (this.hasImage) this.preBlurSourceInto(this.nextAlbumFBO);
                }
            }
            if (options.animationSpeed !== undefined) this._targetAnimationSpeed = Math.max(0, Math.min(16, options.animationSpeed));
            if (options.saturation !== undefined) this._saturation = Math.max(0, Math.min(3, options.saturation));
            if (options.brightness !== undefined) this._brightness = Math.max(0, Math.min(2, options.brightness));
            if (options.contrast !== undefined) this._contrast = Math.max(0, Math.min(2, options.contrast));
            if (options.scale !== undefined) this._scale = Math.max(0.01, Math.min(4, options.scale));
            if (options.dithering !== undefined) this._dithering = Math.max(0, Math.min(0.05, options.dithering));
        }

        normalizeSpotifyUrl(src) {
            if (!src) return "";
            if (src.startsWith("spotify:image:")) {
                return `https://i.scdn.co/image/${src.slice("spotify:image:".length)}`;
            }
            return src;
        }

        preBlurSourceInto(targetFBO) {
            const gl = this.gl;
            if (this._blurPasses === 0) {
                gl.useProgram(this.downProgram);
                this.setupAttributes();
                gl.bindFramebuffer(gl.FRAMEBUFFER, targetFBO.framebuffer);
                gl.viewport(0, 0, ALBUM_SIZE, ALBUM_SIZE);
                gl.activeTexture(gl.TEXTURE0);
                gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
                gl.uniform1i(this.uniforms.down.texture, 0);
                gl.uniform2f(this.uniforms.down.halfpixel, 0.0, 0.0);
                gl.uniform1f(this.uniforms.down.offset, 0.0);
                gl.drawArrays(gl.TRIANGLES, 0, 6);
                return;
            }

            const maxLevel = this._blurPasses <= 4 ? 1 : this._blurPasses <= 14 ? 2 : this._blurPasses <= 26 ? 3 : 4;
            const spread = 0.45 + (Math.min(this._blurPasses, 30) / 10) * 0.75;

            gl.useProgram(this.downProgram);
            this.setupAttributes();
            gl.uniform1i(this.uniforms.down.texture, 0);

            gl.bindFramebuffer(gl.FRAMEBUFFER, this.blurMips[0].framebuffer);
            gl.viewport(0, 0, this.blurMips[0].width, this.blurMips[0].height);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
            gl.uniform2f(this.uniforms.down.halfpixel, 0.5 / ALBUM_SIZE, 0.5 / ALBUM_SIZE);
            gl.uniform1f(this.uniforms.down.offset, spread * 0.75);
            gl.drawArrays(gl.TRIANGLES, 0, 6);

            for (let i = 0; i < maxLevel; i++) {
                const src = this.blurMips[i];
                const dst = this.blurMips[i + 1];
                gl.bindFramebuffer(gl.FRAMEBUFFER, dst.framebuffer);
                gl.viewport(0, 0, dst.width, dst.height);
                gl.bindTexture(gl.TEXTURE_2D, src.texture);
                gl.uniform2f(this.uniforms.down.halfpixel, 0.5 / src.width, 0.5 / src.height);
                gl.uniform1f(this.uniforms.down.offset, spread);
                gl.drawArrays(gl.TRIANGLES, 0, 6);
            }

            gl.useProgram(this.upProgram);
            this.setupAttributes();
            gl.uniform1i(this.uniforms.up.texture, 0);
            for (let i = maxLevel; i > 0; i--) {
                const src = this.blurMips[i];
                const dst = i === 1 ? targetFBO : this.blurMips[i - 1];
                gl.bindFramebuffer(gl.FRAMEBUFFER, dst.framebuffer);
                gl.viewport(0, 0, dst.width, dst.height);
                gl.bindTexture(gl.TEXTURE_2D, src.texture);
                gl.uniform2f(this.uniforms.up.halfpixel, 0.5 / dst.width, 0.5 / dst.height);
                gl.uniform1f(this.uniforms.up.offset, spread);
                gl.drawArrays(gl.TRIANGLES, 0, 6);
            }
        }

        async loadImage(rawSrc) {
            const src = this.normalizeSpotifyUrl(rawSrc);
            if (!src || this.disposed) return;

            let bitmap = null;
            try {
                const res = await fetch(src, { mode: "cors" });
                if (res.ok) {
                    const blob = await res.blob();
                    bitmap = await createImageBitmap(blob);
                }
            } catch (_) {}

            if (!bitmap) {
                bitmap = await new Promise((resolve, reject) => {
                    const img = new Image();
                    if (!src.startsWith("spotify:")) img.crossOrigin = "anonymous";
                    img.onload = () => resolve(img);
                    img.onerror = () => reject(new Error("Failed to load image: " + src));
                    img.src = src;
                });
            }

            if (this.disposed) {
                if (bitmap && typeof bitmap.close === "function") bitmap.close();
                return;
            }

            const gl = this.gl;
            gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
            if (bitmap && typeof bitmap.close === "function") bitmap.close();

            if (!this.hasImage) {
                this.preBlurSourceInto(this.nextAlbumFBO);
                this.preBlurSourceInto(this.currentAlbumFBO);
                this.hasImage = true;
                this.isTransitioning = false;
            } else {
                const swap = this.currentAlbumFBO;
                this.currentAlbumFBO = this.nextAlbumFBO;
                this.nextAlbumFBO = swap;
                this.preBlurSourceInto(this.nextAlbumFBO);
                this.isTransitioning = true;
                this.transitionStartTime = performance.now();
            }
        }

        resize() {
            this.applyDrawingBufferPrecision();
        }

        start() {
            if (this.disposed || this.isPlaying) return;
            this.isPlaying = true;
            this.lastFrameTime = performance.now();
            this.animationId = requestAnimationFrame(this.renderLoop);
        }

        stop() {
            this.isPlaying = false;
            if (this.animationId !== null) {
                cancelAnimationFrame(this.animationId);
                this.animationId = null;
            }
        }

        renderLoop(timestamp) {
            if (!this.isPlaying) return;
            const dt = Math.min(0.1, Math.max(0, (timestamp - this.lastFrameTime) / 1000));
            this.lastFrameTime = timestamp;
            this._animationSpeed += (this._targetAnimationSpeed - this._animationSpeed) * 0.05;
            this.accumulatedTime += dt * this._animationSpeed;
            this.render(this.accumulatedTime, timestamp);
            this.animationId = requestAnimationFrame(this.renderLoop);
        }

        render(time, timestamp = performance.now()) {
            if (this.disposed || !this.hasImage) return;
            const gl = this.gl;
            const width = Math.max(1, this.canvas.width);
            const height = Math.max(1, this.canvas.height);
            const aspect = width / height;

            let blendFactor = 1.0;
            if (this.isTransitioning) {
                const elapsed = Math.max(0, timestamp - this.transitionStartTime);
                blendFactor = this._transitionDuration > 0 ? Math.min(1.0, elapsed / this._transitionDuration) : 1.0;
                if (blendFactor >= 1.0) this.isTransitioning = false;
            }

            let activeTex = this.nextAlbumFBO.texture;
            if (this.isTransitioning && blendFactor < 1.0) {
                gl.useProgram(this.blendProgram);
                this.setupAttributes();
                gl.bindFramebuffer(gl.FRAMEBUFFER, this.blendFBO.framebuffer);
                gl.viewport(0, 0, ALBUM_SIZE, ALBUM_SIZE);
                gl.activeTexture(gl.TEXTURE0);
                gl.bindTexture(gl.TEXTURE_2D, this.currentAlbumFBO.texture);
                gl.uniform1i(this.uniforms.blend.texture1, 0);
                gl.activeTexture(gl.TEXTURE1);
                gl.bindTexture(gl.TEXTURE_2D, this.nextAlbumFBO.texture);
                gl.uniform1i(this.uniforms.blend.texture2, 1);
                const easedBlend = 0.5 - 0.5 * Math.cos(blendFactor * Math.PI);
                gl.uniform1f(this.uniforms.blend.blend, easedBlend);
                gl.drawArrays(gl.TRIANGLES, 0, 6);
                activeTex = this.blendFBO.texture;
            }

            gl.useProgram(this.outputProgram);
            this.setupAttributes();
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.viewport(0, 0, width, height);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, activeTex);
            gl.uniform1i(this.uniforms.output.texture, 0);
            gl.uniform1f(this.uniforms.output.time, time);
            gl.uniform1f(this.uniforms.output.intensity, this._warpIntensity);
            gl.uniform1f(this.uniforms.output.aspect, aspect);
            gl.uniform1f(this.uniforms.output.scale, this._scale);
            gl.uniform1f(this.uniforms.output.saturation, this._saturation);
            gl.uniform1f(this.uniforms.output.brightness, this._brightness);
            gl.uniform1f(this.uniforms.output.contrast, this._contrast);
            gl.uniform1f(this.uniforms.output.dithering, this._dithering);
            gl.uniform2f(this.uniforms.output.resolution, width, height);
            gl.drawArrays(gl.TRIANGLES, 0, 6);
        }

        setupAttributes() {
            const gl = this.gl;
            gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
            gl.enableVertexAttribArray(this.attribs.position);
            gl.vertexAttribPointer(this.attribs.position, 2, gl.FLOAT, false, 0, 0);
            gl.bindBuffer(gl.ARRAY_BUFFER, this.texCoordBuffer);
            gl.enableVertexAttribArray(this.attribs.texCoord);
            gl.vertexAttribPointer(this.attribs.texCoord, 2, gl.FLOAT, false, 0, 0);
        }

        createShader(type, source) {
            const gl = this.gl;
            const shader = gl.createShader(type);
            gl.shaderSource(
                shader,
                this.gl2 && type === gl.FRAGMENT_SHADER ? `precision highp sampler2D;\n${source}` : source
            );
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
                const err = gl.getShaderInfoLog(shader);
                gl.deleteShader(shader);
                throw new Error("Shader compile error: " + err);
            }
            return shader;
        }

        createProgram(vs, fs) {
            const gl = this.gl;
            const vShader = this.createShader(gl.VERTEX_SHADER, vs);
            const fShader = this.createShader(gl.FRAGMENT_SHADER, fs);
            const prog = gl.createProgram();
            gl.attachShader(prog, vShader);
            gl.attachShader(prog, fShader);
            gl.linkProgram(prog);
            gl.deleteShader(vShader);
            gl.deleteShader(fShader);
            return prog;
        }

        createBuffer(data) {
            const gl = this.gl;
            const buf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buf);
            gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
            return buf;
        }

        createTexture() {
            const gl = this.gl;
            const tex = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            return tex;
        }

        createFramebuffer(width, height, useHighPrecision = false) {
            if (this.gl2 && useHighPrecision && this.halfFloatRenderTargets) {
                const gl = this.gl2;
                const texture = this.createTexture();
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
                const framebuffer = gl.createFramebuffer();
                gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
                gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
                if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
                    return { framebuffer, texture, width, height };
                }
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
                return { framebuffer, texture, width, height };
            }
            const gl = this.gl;
            const texture = this.createTexture();
            const canHalf = useHighPrecision && this.halfFloatExt && this.halfFloatLinearExt;
            const type = canHalf ? this.halfFloatExt.HALF_FLOAT_OES : gl.UNSIGNED_BYTE;
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, type, null);
            const framebuffer = gl.createFramebuffer();
            gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
            return { framebuffer, texture, width, height };
        }

        deleteFramebuffer(fbo) {
            if (!fbo) return;
            this.gl.deleteFramebuffer(fbo.framebuffer);
            this.gl.deleteTexture(fbo.texture);
        }

        dispose() {
            if (this.disposed) return;
            this.disposed = true;
            this.stop();
            const gl = this.gl;
            gl.deleteProgram(this.blendProgram);
            gl.deleteProgram(this.downProgram);
            gl.deleteProgram(this.upProgram);
            gl.deleteProgram(this.outputProgram);
            gl.deleteBuffer(this.positionBuffer);
            gl.deleteBuffer(this.texCoordBuffer);
            gl.deleteTexture(this.sourceTexture);
            this.deleteFramebuffer(this.currentAlbumFBO);
            this.deleteFramebuffer(this.nextAlbumFBO);
            this.deleteFramebuffer(this.blendFBO);
            this.blurMips.forEach((fbo) => this.deleteFramebuffer(fbo));
            this.blurMips = [];
        }
    }

    const react = Spicetify.React;

    const KawarpBackground = react.memo(({
        imageUrl,
        active = true,
        blurPasses = 27,
        warpIntensity = 0.8,
        animationSpeed = 0.5,
        saturation = 2.0,
        brightness = 0.5,
        contrast = 2.0,
        scale = 1.0,
        dithering = 0.0045,
    }) => {
        const wrapRef = react.useRef(null);
        const canvasRef = react.useRef(null);
        const engineRef = react.useRef(null);
        const lastImgRef = react.useRef("");

        react.useEffect(() => {
            if (!active || !canvasRef.current || !wrapRef.current) return undefined;
            const canvas = canvasRef.current;
            const wrap = wrapRef.current;

            const syncSize = () => {
                const dpr = Math.min(window.devicePixelRatio || 1, 2);
                const w = Math.max(1, Math.floor((wrap.clientWidth || window.innerWidth) * dpr));
                const h = Math.max(1, Math.floor((wrap.clientHeight || window.innerHeight) * dpr));
                if (canvas.width !== w || canvas.height !== h) {
                    canvas.width = w;
                    canvas.height = h;
                    engineRef.current?.resize();
                }
            };

            syncSize();

            let engine = null;
            try {
                engine = new KawarpEngine(canvas, {
                    blurPasses,
                    warpIntensity,
                    animationSpeed,
                    saturation,
                    brightness,
                    contrast,
                    scale,
                    dithering,
                });
                engineRef.current = engine;
                lastImgRef.current = "";
            } catch (err) {
                console.warn("[Lyrics+] Kawarp WebGL init failed:", err);
                return undefined;
            }

            const syncRunning = () => {
                if (!engineRef.current) return;
                if (document.hidden) engineRef.current.stop();
                else engineRef.current.start();
            };
            syncRunning();

            let ro = null;
            if (typeof ResizeObserver === "function") {
                ro = new ResizeObserver(syncSize);
                ro.observe(wrap);
            }
            window.addEventListener("resize", syncSize);
            document.addEventListener("visibilitychange", syncRunning);

            return () => {
                ro?.disconnect();
                window.removeEventListener("resize", syncSize);
                document.removeEventListener("visibilitychange", syncRunning);
                engine.dispose();
                engineRef.current = null;
                lastImgRef.current = "";
            };
        }, [active]);

        react.useEffect(() => {
            if (!active || !engineRef.current) return;
            engineRef.current.setOptions({
                blurPasses,
                warpIntensity,
                animationSpeed,
                saturation,
                brightness,
                contrast,
                scale,
                dithering,
            });
        }, [active, blurPasses, warpIntensity, animationSpeed, saturation, brightness, contrast, scale, dithering]);

        react.useEffect(() => {
            if (!active || !engineRef.current || !imageUrl) return;
            if (imageUrl === lastImgRef.current) return;
            lastImgRef.current = imageUrl;
            engineRef.current.loadImage(imageUrl).catch(() => {});
        }, [active, imageUrl]);

        if (!active) return null;

        return react.createElement(
            "div",
            {
                ref: wrapRef,
                className: "lp-kawarp-bg",
                "aria-hidden": "true",
            },
            react.createElement("canvas", {
                ref: canvasRef,
                className: "lp-kawarp-canvas",
            })
        );
    });

    window.KawarpBackground = KawarpBackground;
    if (window.LyricsPlus) {
        window.LyricsPlus.KawarpBackground = KawarpBackground;
    }
})();
