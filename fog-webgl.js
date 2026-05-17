const FogRendererWebGL = (function() {
    let gl = null;
    let canvas = null;

    let exploreProgram = null;
    let displayProgram = null;

    let quadBuffer = null;

    let fogTextureA = null;
    let fogTextureB = null;
    let fogFBO_A = null;
    let fogFBO_B = null;
    let readIndex = 0;

    let fogTexSize = 1024;
    let bounds = 600;
    let isInitialized = false;
    let fogCleared = false;
    let edgeSoftness = 3.0;

    let boundaryPts = [
        -500, 200,
         500, 200,
         500, 1200,
        -500, 1200
    ];

    let exploreLocs = {};
    let displayLocs = {};

    const glOptions = {
        alpha: true,
        premultipliedAlpha: false,
        antialias: false,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: false
    };

    const EXPLORE_VS = `
        attribute vec2 a_pos;
        varying vec2 v_uv;
        void main() {
            v_uv = a_pos * 0.5 + 0.5;
            gl_Position = vec4(a_pos, 0.0, 1.0);
        }
    `;

    const EXPLORE_FS = `
        precision mediump float;
        varying vec2 v_uv;
        uniform sampler2D u_fogTex;
        uniform vec2 u_center;
        uniform float u_radius;
        uniform float u_edge;
        uniform float u_texSize;

        void main() {
            float dist = length(v_uv - u_center) * u_texSize;
            float prevExplored = texture2D(u_fogTex, v_uv).r;
            float t = smoothstep(u_radius + u_edge, u_radius - u_edge, dist);
            float explored = max(prevExplored, t);
            gl_FragColor = vec4(explored, 0.0, 0.0, 1.0);
        }
    `;

    const DISPLAY_VS = `
        attribute vec2 a_pos;
        varying vec2 v_uv;
        uniform vec2 u_texOffset;
        uniform vec2 u_texScale;
        void main() {
            v_uv = a_pos * u_texScale + u_texOffset;
            gl_Position = vec4(a_pos, 0.0, 1.0);
        }
    `;

    const DISPLAY_FS = `
        precision mediump float;
        varying vec2 v_uv;
        uniform sampler2D u_fogTex;
        uniform vec3 u_fogColor;
        uniform float u_fogAlpha;
        uniform float u_bounds;
        uniform vec2 u_bp0;
        uniform vec2 u_bp1;
        uniform vec2 u_bp2;
        uniform vec2 u_bp3;

        float cross2d(vec2 a, vec2 b) {
            return a.x * b.y - a.y * b.x;
        }

        bool insideQuad(vec2 p) {
            vec2 e0 = u_bp1 - u_bp0;
            vec2 v0 = p - u_bp0;
            vec2 e1 = u_bp2 - u_bp1;
            vec2 v1 = p - u_bp1;
            vec2 e2 = u_bp3 - u_bp2;
            vec2 v2 = p - u_bp2;
            vec2 e3 = u_bp0 - u_bp3;
            vec2 v3 = p - u_bp3;
            float c0 = cross2d(e0, v0);
            float c1 = cross2d(e1, v1);
            float c2 = cross2d(e2, v2);
            float c3 = cross2d(e3, v3);
            return (c0 >= 0.0 && c1 >= 0.0 && c2 >= 0.0 && c3 >= 0.0) ||
                   (c0 <= 0.0 && c1 <= 0.0 && c2 <= 0.0 && c3 <= 0.0);
        }

        void main() {
            if (v_uv.x < 0.0 || v_uv.x > 1.0 || v_uv.y < 0.0 || v_uv.y > 1.0) {
                gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
                return;
            }
            float halfB = u_bounds * 0.5;
            vec2 worldPos = vec2(v_uv.x * u_bounds - halfB, v_uv.y * u_bounds - halfB);
            if (!insideQuad(worldPos)) {
                gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
                return;
            }
            float explored = texture2D(u_fogTex, v_uv).r;
            float alpha = u_fogAlpha * (1.0 - explored);
            gl_FragColor = vec4(u_fogColor, alpha);
        }
    `;

    function compileShader(type, source) {
        const s = gl.createShader(type);
        gl.shaderSource(s, source);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            console.error('[FogGL] Shader compile error:', gl.getShaderInfoLog(s));
            gl.deleteShader(s);
            return null;
        }
        return s;
    }

    function linkProgram(vs, fs) {
        const p = gl.createProgram();
        gl.attachShader(p, vs);
        gl.attachShader(p, fs);
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
            console.error('[FogGL] Program link error:', gl.getProgramInfoLog(p));
            gl.deleteProgram(p);
            return null;
        }
        return p;
    }

    function buildProgram(vsSrc, fsSrc) {
        const vs = compileShader(gl.VERTEX_SHADER, vsSrc);
        const fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
        if (!vs || !fs) return null;
        const prog = linkProgram(vs, fs);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        return prog;
    }

    function createQuadBuffer() {
        quadBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
            -1, -1,  1, -1,  -1, 1,
            -1,  1,  1, -1,   1, 1
        ]), gl.STATIC_DRAW);
    }

    function bindQuad(attribLoc) {
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
        gl.enableVertexAttribArray(attribLoc);
        gl.vertexAttribPointer(attribLoc, 2, gl.FLOAT, false, 0, 0);
    }

    function createTexture(size) {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return tex;
    }

    function createFBO(texture) {
        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
            console.error('[FogGL] FBO incomplete');
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return fbo;
    }

    function init(canvasElement) {
        canvas = canvasElement;
        try {
            gl = canvas.getContext('webgl', glOptions) ||
                 canvas.getContext('experimental-webgl', glOptions);
            if (!gl) {
                console.warn('[FogGL] WebGL不可用');
                return false;
            }

            const dbg = gl.getExtension('WEBGL_debug_renderer_info');
            if (dbg) {
                console.log('[FogGL] GPU:', gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL),
                    '-', gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
            }

            exploreProgram = buildProgram(EXPLORE_VS, EXPLORE_FS);
            displayProgram = buildProgram(DISPLAY_VS, DISPLAY_FS);
            if (!exploreProgram || !displayProgram) return false;

            exploreLocs = {
                a_pos: gl.getAttribLocation(exploreProgram, 'a_pos'),
                u_fogTex: gl.getUniformLocation(exploreProgram, 'u_fogTex'),
                u_center: gl.getUniformLocation(exploreProgram, 'u_center'),
                u_radius: gl.getUniformLocation(exploreProgram, 'u_radius'),
                u_edge: gl.getUniformLocation(exploreProgram, 'u_edge'),
                u_texSize: gl.getUniformLocation(exploreProgram, 'u_texSize')
            };
            displayLocs = {
                a_pos: gl.getAttribLocation(displayProgram, 'a_pos'),
                u_fogTex: gl.getUniformLocation(displayProgram, 'u_fogTex'),
                u_fogColor: gl.getUniformLocation(displayProgram, 'u_fogColor'),
                u_fogAlpha: gl.getUniformLocation(displayProgram, 'u_fogAlpha'),
                u_texOffset: gl.getUniformLocation(displayProgram, 'u_texOffset'),
                u_texScale: gl.getUniformLocation(displayProgram, 'u_texScale'),
                u_bounds: gl.getUniformLocation(displayProgram, 'u_bounds'),
                u_bp0: gl.getUniformLocation(displayProgram, 'u_bp0'),
                u_bp1: gl.getUniformLocation(displayProgram, 'u_bp1'),
                u_bp2: gl.getUniformLocation(displayProgram, 'u_bp2'),
                u_bp3: gl.getUniformLocation(displayProgram, 'u_bp3')
            };

            createQuadBuffer();

            fogTextureA = createTexture(fogTexSize);
            fogTextureB = createTexture(fogTexSize);
            fogFBO_A = createFBO(fogTextureA);
            fogFBO_B = createFBO(fogTextureB);

            readIndex = 0;
            isInitialized = true;
            fogCleared = false;
            console.log('[FogGL] 初始化成功 (Ping-Pong FBO)');
            return true;
        } catch (e) {
            console.error('[FogGL] 初始化失败:', e);
            return false;
        }
    }

    function setBounds(newBounds) {
        bounds = newBounds;
    }

    function setBoundaryPoints(pts) {
        if (pts && pts.length === 4) {
            boundaryPts = [];
            for (let i = 0; i < 4; i++) {
                boundaryPts.push(pts[i].x, pts[i].y);
            }
        }
    }

    function setEdgeSoftness(value) {
        edgeSoftness = Math.max(0.5, value);
    }

    function clearFog() {
        if (!isInitialized || !gl) return;

        gl.disable(gl.BLEND);

        gl.bindFramebuffer(gl.FRAMEBUFFER, fogFBO_A);
        gl.viewport(0, 0, fogTexSize, fogTexSize);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.bindFramebuffer(gl.FRAMEBUFFER, fogFBO_B);
        gl.viewport(0, 0, fogTexSize, fogTexSize);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        readIndex = 0;
        fogCleared = true;
    }

    function worldToTex(wx, wy) {
        const halfB = bounds / 2;
        return [
            (wx + halfB) / bounds,
            (wy + halfB) / bounds
        ];
    }

    function explorePoint(wx, wy, worldRadius) {
        if (!isInitialized || !gl || !fogCleared) return;
        if (!isFinite(wx) || !isFinite(wy) || !isFinite(worldRadius)) return;

        const [cx, cy] = worldToTex(wx, wy);
        const texRadius = (worldRadius / bounds) * fogTexSize;
        if (texRadius < 0.5) return;

        const readTex = readIndex === 0 ? fogTextureA : fogTextureB;
        const writeFBO = readIndex === 0 ? fogFBO_B : fogFBO_A;

        gl.bindFramebuffer(gl.FRAMEBUFFER, writeFBO);
        gl.viewport(0, 0, fogTexSize, fogTexSize);
        gl.disable(gl.BLEND);

        gl.useProgram(exploreProgram);
        bindQuad(exploreLocs.a_pos);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, readTex);
        gl.uniform1i(exploreLocs.u_fogTex, 0);
        gl.uniform2f(exploreLocs.u_center, cx, cy);
        gl.uniform1f(exploreLocs.u_radius, texRadius);
        gl.uniform1f(exploreLocs.u_edge, edgeSoftness);
        gl.uniform1f(exploreLocs.u_texSize, fogTexSize);

        gl.drawArrays(gl.TRIANGLES, 0, 6);

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        readIndex = 1 - readIndex;
    }

    function render(cameraX, cameraY, cameraZoom) {
        if (!isInitialized || !gl || !canvas || !fogCleared) return;

        if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
            canvas.width = canvas.clientWidth;
            canvas.height = canvas.clientHeight;
        }
        if (canvas.width === 0 || canvas.height === 0) return;

        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

        const readTex = readIndex === 0 ? fogTextureA : fogTextureB;

        gl.useProgram(displayProgram);

        const halfB = bounds / 2;
        const cw = canvas.width;
        const ch = canvas.height;
        const scX = (cw / 2) / (cameraZoom * bounds);
        const scY = (ch / 2) / (cameraZoom * bounds);
        const ofX = (cameraX + halfB) / bounds;
        const ofY = (cameraY + halfB) / bounds;

        gl.uniform2f(displayLocs.u_texOffset, ofX, ofY);
        gl.uniform2f(displayLocs.u_texScale, scX, scY);
        gl.uniform3f(displayLocs.u_fogColor, 0.118, 0.161, 0.231);
        gl.uniform1f(displayLocs.u_fogAlpha, 0.9);
        gl.uniform1f(displayLocs.u_bounds, bounds);
        gl.uniform2f(displayLocs.u_bp0, boundaryPts[0], boundaryPts[1]);
        gl.uniform2f(displayLocs.u_bp1, boundaryPts[2], boundaryPts[3]);
        gl.uniform2f(displayLocs.u_bp2, boundaryPts[4], boundaryPts[5]);
        gl.uniform2f(displayLocs.u_bp3, boundaryPts[6], boundaryPts[7]);

        bindQuad(displayLocs.a_pos);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, readTex);
        gl.uniform1i(displayLocs.u_fogTex, 0);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    function dispose() {
        if (gl) {
            if (fogFBO_A) gl.deleteFramebuffer(fogFBO_A);
            if (fogFBO_B) gl.deleteFramebuffer(fogFBO_B);
            if (fogTextureA) gl.deleteTexture(fogTextureA);
            if (fogTextureB) gl.deleteTexture(fogTextureB);
            if (quadBuffer) gl.deleteBuffer(quadBuffer);
            if (exploreProgram) gl.deleteProgram(exploreProgram);
            if (displayProgram) gl.deleteProgram(displayProgram);
        }
        gl = null;
        canvas = null;
        fogTextureA = null;
        fogTextureB = null;
        fogFBO_A = null;
        fogFBO_B = null;
        quadBuffer = null;
        exploreProgram = null;
        displayProgram = null;
        isInitialized = false;
        fogCleared = false;
    }

    function isInsideBoundaryQuad(px, py) {
        const bp = boundaryPts;
        function cross2d(ax, ay, bx, by) {
            return ax * by - ay * bx;
        }
        const e0x = bp[2] - bp[0], e0y = bp[3] - bp[1];
        const v0x = px - bp[0],   v0y = py - bp[1];
        const e1x = bp[4] - bp[2], e1y = bp[5] - bp[3];
        const v1x = px - bp[2],   v1y = py - bp[3];
        const e2x = bp[6] - bp[4], e2y = bp[7] - bp[5];
        const v2x = px - bp[4],   v2y = py - bp[5];
        const e3x = bp[0] - bp[6], e3y = bp[1] - bp[7];
        const v3x = px - bp[6],   v3y = py - bp[7];
        const c0 = cross2d(e0x, e0y, v0x, v0y);
        const c1 = cross2d(e1x, e1y, v1x, v1y);
        const c2 = cross2d(e2x, e2y, v2x, v2y);
        const c3 = cross2d(e3x, e3y, v3x, v3y);
        return (c0 >= 0 && c1 >= 0 && c2 >= 0 && c3 >= 0) ||
               (c0 <= 0 && c1 <= 0 && c2 <= 0 && c3 <= 0);
    }

    function getExplorationPercentage() {
        if (!gl || !isInitialized) return 0;
        const readFBO = readIndex === 0 ? fogFBO_A : fogFBO_B;
        gl.bindFramebuffer(gl.FRAMEBUFFER, readFBO);
        const size = fogTexSize * fogTexSize;
        const pixels = new Uint8Array(size * 4);
        gl.readPixels(0, 0, fogTexSize, fogTexSize, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        let explored = 0;
        let inBounds = 0;
        const halfB = bounds * 0.5;
        for (let i = 0; i < size; i++) {
            const px = (i % fogTexSize) / fogTexSize * bounds - halfB;
            const py = Math.floor(i / fogTexSize) / fogTexSize * bounds - halfB;
            if (!isInsideBoundaryQuad(px, py)) continue;
            inBounds++;
            const red = pixels[i * 4 + 0];
            if (red > 128) {
                explored++;
            }
        }
        if (inBounds === 0) return 0;
        return Math.round(explored / inBounds * 1000) / 10;
    }

    return {
        init: init,
        setBounds: setBounds,
        setBoundaryPoints: setBoundaryPoints,
        setEdgeSoftness: setEdgeSoftness,
        clearFog: clearFog,
        explorePoint: explorePoint,
        render: render,
        dispose: dispose,
        getExplorationPercentage: getExplorationPercentage
    };
})();

let fogRendererWebGL = FogRendererWebGL;
