// ==================== 配置和常量 ====================
const CONFIG = {
    usvCount: 3,
    maxDronesPerUSV: 2,
    simulationSpeed: 1,
    usvMaxSpeed: 15,
    uavMaxSpeed: 50,
    usvTurnRate: 2,
    uavTurnRate: 5,
    
    usvPhysics: {
        maxRudderAngle: Math.PI / 3,
        minTurnRadius: 2,
        maxTurnRadius: 20,
        rudderSpeed: 1.5,
        acceleration: 8,
        deceleration: 5,
        dragCoefficient: 0.02,
        inertia: 0.85
    },
    
    fog: {
        enabled: true,
        gridSize: 15,
        fogColor: 'rgba(30, 41, 59, 0.9)',
        usvDetectionRadius: 80,
        uavDetectionRadius: 150
    },

    rescue: {
        distance: 20,
        time: 10
    },
    salvage: {
        distance: 20,
        time: 30
    }
};

// ==================== 全局态势数据API ====================
const SimulationAPI = {

    // ==================== 仿真控制 ====================

    start: function() {
        if (!window.simulationStarted) {
            window.simulationStarted = true;
            lastTime = Date.now();
            animate();
            return { success: true, message: '仿真已启动' };
        }
        return { success: true, message: '仿真已在运行' };
    },

    pause: function() {
        if (window.simulationStarted) {
            window.simulationStarted = false;
            return { success: true, message: '仿真已暂停' };
        }
        return { success: true, message: '仿真未在运行' };
    },

    resume: function() {
        return this.start();
    },

    reset: function() {
        window.simulationStarted = false;
        simTime = 0;
        usvs.length = 0;
        uavs = [];
        rescueTargets = [];
        salvageItems = [];
        rescueIdCounter = 0;
        salvageIdCounter = 0;
        exploredCircles = [];
        selectedEntity = null;
        camera = { x: 0, y: 0, zoom: 1 };
        initFog();
        updateEntitySelect();
        updateDataPanel();
        updateStatusBar();
        return { success: true, message: '仿真已重置' };
    },

    getSimTime: function() {
        return { simTime: simTime, running: !!window.simulationStarted };
    },

    setSimulationSpeed: function(speed) {
        CONFIG.simulationSpeed = Math.max(0.1, Math.min(10, speed));
        return { success: true, simulationSpeed: CONFIG.simulationSpeed };
    },

    getSimulationSpeed: function() {
        return { simulationSpeed: CONFIG.simulationSpeed };
    },

    // ==================== 场景初始化 ====================

    initializeScenario: function(config) {
        try {
            const global = config.global || {};
            const usvConfigs = config.usvs || [];
            const rescueConfigs = config.rescueTargets || [];
            const salvageConfigs = config.salvageItems || [];

            CONFIG.simulationSpeed = global.simSpeed || 1;

            if (global.boundaryPoints && global.boundaryPoints.length === 4) {
                boundaryPoints = global.boundaryPoints.map(p => ({ x: p.x || 0, y: p.y || 0 }));
            } else {
                const bx = global.boundsX || global.bounds || 500;
                const by = global.boundsY || global.bounds || 500;
                boundaryPoints = [
                    { x: -bx, y: -by },
                    { x: bx, y: -by },
                    { x: bx, y: by },
                    { x: -bx, y: by }
                ];
            }

            if (global.fog !== undefined) {
                CONFIG.fog.enabled = !!global.fog;
            }
            if (global.usvDetectionRadius) {
                CONFIG.fog.usvDetectionRadius = global.usvDetectionRadius;
            }
            if (global.uavDetectionRadius) {
                CONFIG.fog.uavDetectionRadius = global.uavDetectionRadius;
            }
            if (global.usvMaxSpeed) {
                CONFIG.usvMaxSpeed = global.usvMaxSpeed;
            }
            if (global.uavMaxSpeed) {
                CONFIG.uavMaxSpeed = global.uavMaxSpeed;
            }
            if (global.minTurnRadius) {
                CONFIG.usvPhysics.minTurnRadius = global.minTurnRadius;
            }
            if (global.maxTurnRadius) {
                CONFIG.usvPhysics.maxTurnRadius = global.maxTurnRadius;
            }
            if (global.rescueDistance !== undefined) {
                CONFIG.rescue.distance = global.rescueDistance;
            }
            if (global.rescueTime !== undefined) {
                CONFIG.rescue.time = global.rescueTime;
            }
            if (global.salvageDistance !== undefined) {
                CONFIG.salvage.distance = global.salvageDistance;
            }
            if (global.salvageTime !== undefined) {
                CONFIG.salvage.time = global.salvageTime;
            }

            usvs.length = 0;
            uavs = [];
            rescueTargets = [];
            salvageItems = [];
            rescueIdCounter = 0;
            salvageIdCounter = 0;

            usvConfigs.forEach((usvConfig, index) => {
                const headingRad = (90 - (usvConfig.heading || 0)) * Math.PI / 180;
                const usv = new USV(`USV-${usvConfig.id || index + 1}`, usvConfig.x || 0, usvConfig.y || 0, usvConfig.speed || 0, headingRad);
                usv.droneCount = usvConfig.drones || 0;
                usv.maxDrones = usvConfig.drones || 0;

                for (let i = 0; i < usv.droneCount; i++) {
                    const uav = new UAV(`UAV-${uavs.length + 1}`, usv.id);
                    uav.position = { ...usv.position };
                    uav.heading = usv.heading;
                    uavs.push(uav);
                }

                if (usvConfig.waypoints) {
                    usv.waypoints = usvConfig.waypoints.map(wp => ({
                        x: wp.x || 0,
                        y: wp.y || 0,
                        speed: wp.speed !== undefined ? wp.speed : usv.targetSpeed
                    }));
                    usv.currentWaypointIndex = 0;
                }

                usvs.push(usv);
            });

            rescueConfigs.forEach(rc => {
                this.addRescueTarget(rc.x || 0, rc.y || 0, rc.waitTime || 7200, rc.label || '');
            });

            salvageConfigs.forEach(sc => {
                this.addSalvageItem(sc.x || 0, sc.y || 0, sc.label || '');
            });

            initFog();
            if (webGLReady && typeof fogRendererWebGL !== 'undefined') {
                const extent = getBoundaryMaxExtent();
                fogRendererWebGL.setBounds(Math.max(extent * 2.4, 600));
                fogRendererWebGL.setBoundaryPoints(boundaryPoints);
            }

            updateEntitySelect();
            setupDataPanelEvents();
            updateDataPanel();
            updateStatusBar();
            updateFogUI();
            if (usvs.length > 0) {
                selectedEntity = usvs[0];
                updateControlPanel();
            }

            return {
                success: true,
                message: '场景初始化成功',
                usvCount: usvs.length,
                uavCount: uavs.length,
                rescueCount: rescueTargets.length,
                salvageCount: salvageItems.length
            };
        } catch (error) {
            return { success: false, error: error.message };
        }
    },

    quickInit: function(options) {
        const opts = options || {};
        const bx = opts.boundsX || 500;
        const by = opts.boundsY || 500;
        const usvCount = opts.usvCount || 3;
        const usvSpacing = opts.usvSpacing || 40;
        const rescueCount = opts.rescueCount || 0;
        const salvageCount = opts.salvageCount || 0;
        const defaultWaitTime = opts.defaultWaitTime || 60;
        const simSpeed = opts.simSpeed || 1;
        const fogEnabled = opts.fogEnabled !== undefined ? opts.fogEnabled : true;
        const maxDrones = opts.maxDrones || 2;

        boundaryPoints = opts.boundaryPoints || [
            { x: -bx, y: -by },
            { x: bx, y: -by },
            { x: bx, y: by },
            { x: -bx, y: by }
        ];

        const usvConfigs = [];
        for (let i = 0; i < usvCount; i++) {
            usvConfigs.push({
                id: i + 1,
                x: i * usvSpacing,
                y: 0,
                heading: 0,
                speed: 0,
                drones: maxDrones
            });
        }

        const rescueConfigs = [];
        for (let i = 0; i < rescueCount; i++) {
            const pt = getRandomPointInBoundary();
            rescueConfigs.push({
                x: Math.round(pt.x),
                y: Math.round(pt.y),
                waitTime: defaultWaitTime,
                label: '人员' + (i + 1)
            });
        }

        const salvageConfigs = [];
        for (let i = 0; i < salvageCount; i++) {
            const pt = getRandomPointInBoundary();
            salvageConfigs.push({
                x: Math.round(pt.x),
                y: Math.round(pt.y),
                label: '物资' + (i + 1)
            });
        }

        return this.initializeScenario({
            global: {
                simSpeed: simSpeed,
                boundaryPoints: boundaryPoints,
                fog: fogEnabled,
                usvMaxSpeed: opts.usvMaxSpeed || 15,
                uavMaxSpeed: opts.uavMaxSpeed || 50,
                minTurnRadius: opts.minTurnRadius || 2,
                maxTurnRadius: opts.maxTurnRadius || 20,
                usvDetectionRadius: opts.usvDetectionRadius || 80,
                uavDetectionRadius: opts.uavDetectionRadius || 150,
                rescueDistance: opts.rescueDistance !== undefined ? opts.rescueDistance : 20,
                rescueTime: opts.rescueTime !== undefined ? opts.rescueTime : 10,
                salvageDistance: opts.salvageDistance !== undefined ? opts.salvageDistance : 20,
                salvageTime: opts.salvageTime !== undefined ? opts.salvageTime : 30
            },
            usvs: usvConfigs,
            rescueTargets: rescueConfigs,
            salvageItems: salvageConfigs
        });
    },

    // ==================== 配置管理 ====================

    getConfig: function() {
        return JSON.parse(JSON.stringify(CONFIG));
    },

    setConfig: function(newConfig) {
        if (newConfig.simulationSpeed !== undefined) CONFIG.simulationSpeed = newConfig.simulationSpeed;
        if (newConfig.usvMaxSpeed !== undefined) CONFIG.usvMaxSpeed = newConfig.usvMaxSpeed;
        if (newConfig.uavMaxSpeed !== undefined) CONFIG.uavMaxSpeed = newConfig.uavMaxSpeed;
        if (newConfig.usvPhysics) {
            Object.assign(CONFIG.usvPhysics, newConfig.usvPhysics);
        }
        if (newConfig.fog) {
            Object.assign(CONFIG.fog, newConfig.fog);
        }
        return { success: true, config: JSON.parse(JSON.stringify(CONFIG)) };
    },

    // ==================== 边界管理 ====================

    getBoundaryPoints: function() {
        return boundaryPoints.map(p => ({ x: p.x, y: p.y }));
    },

    setBoundaryPoints: function(pts) {
        if (!pts || pts.length !== 4) return { success: false, error: '需要4个边界点' };
        boundaryPoints = pts.map(p => ({ x: p.x || 0, y: p.y || 0 }));
        if (webGLReady && typeof fogRendererWebGL !== 'undefined') {
            const extent = getBoundaryMaxExtent();
            fogRendererWebGL.setBounds(Math.max(extent * 2.4, 600));
            fogRendererWebGL.setBoundaryPoints(boundaryPoints);
        }
        return { success: true, boundaryPoints: boundaryPoints };
    },

    // ==================== 迷雾控制 ====================

    setFogEnabled: function(enabled) {
        CONFIG.fog.enabled = !!enabled;
        const fogCanvas = document.getElementById('fog-canvas-webgl');
        if (fogCanvas) {
            fogCanvas.style.display = CONFIG.fog.enabled ? 'block' : 'none';
        }
        updateFogUI();
        return { success: true, fogEnabled: CONFIG.fog.enabled };
    },

    getFogEnabled: function() {
        return { fogEnabled: CONFIG.fog.enabled };
    },

    clearFog: function() {
        initFog();
        return { success: true, message: '迷雾已清除' };
    },

    setFogDetectionRadius: function(usvRadius, uavRadius) {
        if (usvRadius !== undefined) CONFIG.fog.usvDetectionRadius = usvRadius;
        if (uavRadius !== undefined) CONFIG.fog.uavDetectionRadius = uavRadius;
        return { success: true, usvDetectionRadius: CONFIG.fog.usvDetectionRadius, uavDetectionRadius: CONFIG.fog.uavDetectionRadius };
    },

    getExploredArea: function() {
        return {
            circleCount: exploredCircles.length,
            circles: exploredCircles.slice(-100)
        };
    },

    isPointExplored: function(x, y) {
        return { x, y, explored: isPointExplored(x, y) };
    },

    // ==================== 摄像头控制 ====================

    setCamera: function(x, y, zoom) {
        if (x !== undefined) camera.x = x;
        if (y !== undefined) camera.y = y;
        if (zoom !== undefined) camera.zoom = Math.max(0.01, Math.min(5, zoom));
        return { success: true, camera: { x: camera.x, y: camera.y, zoom: camera.zoom } };
    },

    getCamera: function() {
        return { x: camera.x, y: camera.y, zoom: camera.zoom };
    },

    lookAt: function(x, y, zoom) {
        camera.x = x;
        camera.y = y;
        if (zoom !== undefined) camera.zoom = Math.max(0.01, Math.min(5, zoom));
        return { success: true, camera: { x: camera.x, y: camera.y, zoom: camera.zoom } };
    },

    // ==================== USV管理 ====================

    addUSV: function(id, x, y, heading, speed, drones) {
        const usvId = id || `USV-${usvs.length + 1}`;
        const existing = usvs.find(u => u.id === usvId);
        if (existing) return { success: false, error: 'USV ID already exists' };
        const headingRad = (90 - (heading || 0)) * Math.PI / 180;
        const usv = new USV(usvId, x || 0, y || 0, speed || 0, headingRad);
        usv.droneCount = drones || 0;
        usv.maxDrones = drones || 0;
        for (let i = 0; i < usv.droneCount; i++) {
            const uav = new UAV(`UAV-${uavs.length + 1}`, usv.id);
            uav.position = { ...usv.position };
            uav.heading = usv.heading;
            uavs.push(uav);
        }
        usvs.push(usv);
        updateEntitySelect();
        return { success: true, id: usvId };
    },

    removeUSV: function(id) {
        const index = usvs.findIndex(u => u.id === id);
        if (index === -1) return { success: false, error: 'USV not found' };
        uavs = uavs.filter(u => u.usvId !== id);
        usvs.splice(index, 1);
        if (selectedEntity && selectedEntity.id === id) {
            selectedEntity = usvs.length > 0 ? usvs[0] : null;
            updateControlPanel();
        }
        updateEntitySelect();
        return { success: true };
    },

    getUSVList: function() {
        return usvs.map(u => u.id);
    },

    // ==================== 平台控制 ====================

    controlUSV: function(id, speed, heading) {
        const usv = usvs.find(u => u.id === id);
        if (!usv) return { success: false, error: 'USV not found' };
        if (speed !== undefined) usv.targetSpeed = Math.min(Math.max(speed, 0), CONFIG.usvMaxSpeed);
        if (heading !== undefined) usv.targetHeading = (90 - heading) * Math.PI / 180;
        if (selectedEntity === usv) updateControlPanel();
        return { success: true, id: id };
    },

    controlUSVRad: function(id, speed, headingRad) {
        const usv = usvs.find(u => u.id === id);
        if (!usv) return { success: false, error: 'USV not found' };
        if (speed !== undefined) usv.targetSpeed = Math.min(Math.max(speed, 0), CONFIG.usvMaxSpeed);
        if (headingRad !== undefined) usv.targetHeading = headingRad;
        if (selectedEntity === usv) updateControlPanel();
        return { success: true, id: id };
    },

    controlUAV: function(id, speed, heading, altitude) {
        const uav = uavs.find(u => u.id === id);
        if (!uav) return { success: false, error: 'UAV not found' };
        if (speed !== undefined) uav.targetSpeed = Math.min(Math.max(speed, 0), CONFIG.uavMaxSpeed);
        if (heading !== undefined) uav.targetHeading = (90 - heading) * Math.PI / 180;
        if (altitude !== undefined) uav.targetAltitude = Math.max(altitude, 3);
        if (selectedEntity === uav) updateControlPanel();
        return { success: true, id: id };
    },

    controlUAVRad: function(id, speed, headingRad, altitude) {
        const uav = uavs.find(u => u.id === id);
        if (!uav) return { success: false, error: 'UAV not found' };
        if (speed !== undefined) uav.targetSpeed = Math.min(Math.max(speed, 0), CONFIG.uavMaxSpeed);
        if (headingRad !== undefined) uav.targetHeading = headingRad;
        if (altitude !== undefined) uav.targetAltitude = Math.max(altitude, 3);
        if (selectedEntity === uav) updateControlPanel();
        return { success: true, id: id };
    },

    stopUSV: function(id) {
        const usv = usvs.find(u => u.id === id);
        if (!usv) return { success: false, error: 'USV not found' };
        usv.targetSpeed = 0;
        if (selectedEntity === usv) updateControlPanel();
        return { success: true, id: id };
    },

    stopAllUSVs: function() {
        usvs.forEach(usv => { usv.targetSpeed = 0; });
        updateControlPanel();
        return { success: true, count: usvs.length };
    },

    // ==================== 状态查询 ====================

    getFullStatus: function() {
        return {
            timestamp: Date.now(),
            simTime: simTime,
            running: !!window.simulationStarted,
            simulationSpeed: CONFIG.simulationSpeed,
            bounds: getBoundaryMaxExtent(),
            boundaryPoints: boundaryPoints.map(p => ({ x: p.x, y: p.y })),
            config: JSON.parse(JSON.stringify(CONFIG)),
            statistics: {
                usvCount: usvs.length,
                uavCount: uavs.length,
                flyingUAVCount: uavs.filter(u => u.isFlying).length,
                dockedUAVCount: uavs.filter(u => !u.isFlying && u.usvId).length,
                rescueWaiting: rescueTargets.filter(t => t.status === 'waiting').length,
                rescueTiming: rescueTargets.filter(t => t.status === 'timing').length,
                rescueRescued: rescueTargets.filter(t => t.status === 'rescued').length,
                rescueExpired: rescueTargets.filter(t => t.status === 'expired').length,
                salvageAvailable: salvageItems.filter(t => t.status === 'available').length,
                salvageSalvaged: salvageItems.filter(t => t.status === 'salvaged').length
            },
            usvs: usvs.map(usv => ({
                id: usv.id,
                position: { x: usv.position.x, y: usv.position.y },
                velocity: { x: usv.velocity.x, y: usv.velocity.y },
                heading: usv.heading,
                headingDeg: (90 - usv.heading * 180 / Math.PI + 360) % 360,
                angularVelocity: usv.angularVelocity,
                speed: usv.speed,
                targetSpeed: usv.targetSpeed,
                targetHeading: usv.targetHeading,
                rudderAngle: usv.rudderAngle,
                targetRudderAngle: usv.targetRudderAngle,
                droneCount: usv.droneCount,
                maxDrones: usv.maxDrones,
                status: 'ACTIVE',
                waypoints: usv.waypoints ? usv.waypoints.map(wp => ({ ...wp })) : [],
                currentWaypointIndex: usv.currentWaypointIndex || 0
            })),
            uavs: uavs.map(uav => ({
                id: uav.id,
                usvId: uav.usvId,
                position: { x: uav.position.x, y: uav.position.y },
                velocity: { x: uav.velocity.x, y: uav.velocity.y },
                heading: uav.heading,
                headingDeg: (90 - uav.heading * 180 / Math.PI + 360) % 360,
                speed: uav.speed,
                targetSpeed: uav.targetSpeed,
                targetHeading: uav.targetHeading,
                altitude: uav.altitude,
                targetAltitude: uav.targetAltitude,
                isFlying: uav.isFlying,
                isLanding: uav.isLanding,
                status: uav.isFlying ? 'FLYING' : (uav.usvId ? 'DOCKED' : 'IDLE'),
                waypoints: uav.waypoints ? uav.waypoints.map(wp => ({ ...wp })) : [],
                currentWaypointIndex: uav.currentWaypointIndex || 0
            })),
            rescueTargets: this.getRescueTargets(),
            salvageItems: this.getSalvageItems()
        };
    },

    getUSVStatus: function(id) {
        const usv = usvs.find(u => u.id === id);
        if (!usv) return null;
        return {
            id: usv.id,
            position: { x: usv.position.x, y: usv.position.y },
            velocity: { x: usv.velocity.x, y: usv.velocity.y },
            heading: usv.heading,
            headingDeg: (90 - usv.heading * 180 / Math.PI + 360) % 360,
            angularVelocity: usv.angularVelocity,
            speed: usv.speed,
            targetSpeed: usv.targetSpeed,
            targetHeading: usv.targetHeading,
            rudderAngle: usv.rudderAngle,
            targetRudderAngle: usv.targetRudderAngle,
            droneCount: usv.droneCount,
            maxDrones: usv.maxDrones,
            waypoints: usv.waypoints ? usv.waypoints.map(wp => ({ ...wp })) : [],
            currentWaypointIndex: usv.currentWaypointIndex || 0
        };
    },

    getUAVStatus: function(id) {
        const uav = uavs.find(u => u.id === id);
        if (!uav) return null;
        return {
            id: uav.id,
            usvId: uav.usvId,
            position: { x: uav.position.x, y: uav.position.y },
            velocity: { x: uav.velocity.x, y: uav.velocity.y },
            heading: uav.heading,
            headingDeg: (90 - uav.heading * 180 / Math.PI + 360) % 360,
            speed: uav.speed,
            altitude: uav.altitude,
            isFlying: uav.isFlying,
            isLanding: uav.isLanding
        };
    },

    // ==================== 无人机操作 ====================

    launchUAVFromUSV: function(usvId) {
        const usv = usvs.find(u => u.id === usvId);
        if (!usv) return { success: false, error: 'USV not found' };
        if (usv.droneCount <= 0) return { success: false, error: 'No drones available' };
        const uav = uavs.find(u => u.usvId === usvId && !u.isFlying);
        if (!uav) return { success: false, error: 'No drone to launch' };
        usv.droneCount--;
        uav.usvId = null;
        uav.isFlying = true;
        uav.targetSpeed = 40;
        uav.targetAltitude = 50;
        return { success: true, uavId: uav.id };
    },

    landUAV: function(uavId, targetUsvId) {
        const uav = uavs.find(u => u.id === uavId);
        if (!uav) return { success: false, error: 'UAV not found' };
        if (!uav.isFlying) return { success: false, error: 'UAV is not flying' };

        let usv;
        if (targetUsvId) {
            usv = usvs.find(u => u.id === targetUsvId);
        } else {
            let nearestDist = Infinity;
            usvs.forEach(u => {
                if (u.droneCount < u.maxDrones) {
                    const dist = Math.hypot(u.position.x - uav.position.x, u.position.y - uav.position.y);
                    if (dist < nearestDist) {
                        nearestDist = dist;
                        usv = u;
                    }
                }
            });
        }

        if (!usv) return { success: false, error: 'No available USV to land on' };
        if (usv.droneCount >= usv.maxDrones) return { success: false, error: 'USV is full' };

        uav.isLanding = true;
        uav.landingUSV = usv.id;
        usv.droneCount++;
        return { success: true, usvId: usv.id };
    },

    // ==================== 航点管理 ====================

    setUSVWaypoints: function(usvId, waypoints) {
        const usv = usvs.find(u => u.id === usvId);
        if (!usv) return { success: false, error: 'USV not found' };

        usv.waypoints = waypoints.map(wp => ({
            x: wp.x || 0,
            y: wp.y || 0,
            speed: wp.speed !== undefined ? wp.speed : usv.targetSpeed
        }));
        usv.currentWaypointIndex = 0;
        usv.waypointMode = true;

        return { success: true, id: usvId, waypointCount: usv.waypoints.length };
    },

    setUAVWaypoints: function(uavId, waypoints) {
        const uav = uavs.find(u => u.id === uavId);
        if (!uav) return { success: false, error: 'UAV not found' };
        if (!uav.isFlying) return { success: false, error: 'UAV is not flying' };

        uav.waypoints = waypoints.map(wp => ({
            x: wp.x || 0,
            y: wp.y || 0,
            altitude: wp.altitude !== undefined ? wp.altitude : uav.targetAltitude,
            speed: wp.speed !== undefined ? wp.speed : uav.targetSpeed
        }));
        uav.currentWaypointIndex = 0;
        uav.waypointMode = true;

        return { success: true, id: uavId, waypointCount: uav.waypoints.length };
    },

    clearUSVWaypoints: function(usvId) {
        const usv = usvs.find(u => u.id === usvId);
        if (!usv) return { success: false, error: 'USV not found' };

        usv.waypoints = [];
        usv.currentWaypointIndex = 0;
        usv.waypointMode = false;

        return { success: true, id: usvId };
    },

    clearUAVWaypoints: function(uavId) {
        const uav = uavs.find(u => u.id === uavId);
        if (!uav) return { success: false, error: 'UAV not found' };

        uav.waypoints = [];
        uav.currentWaypointIndex = 0;
        uav.waypointMode = false;

        return { success: true, id: uavId };
    },

    // ==================== 辅助工具 ====================

    addGuideLine: function(x1, y1, x2, y2, color, lineWidth, label) {
        const lineId = 'guide_line_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        guideLines.push({ id: lineId, x1, y1, x2, y2, color: color || 'rgba(255, 0, 0, 0.8)', lineWidth: lineWidth || 2, label: label || '' });
        return { success: true, id: lineId };
    },

    addGuideBox: function(x, y, width, height, color, fill, label) {
        const boxId = 'guide_box_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        guideBoxes.push({ id: boxId, x, y, width, height, color: color || 'rgba(0, 255, 0, 0.6)', fill: fill || false, label: label || '' });
        return { success: true, id: boxId };
    },

    addGuidePoint: function(x, y, size, color, label) {
        const pointId = 'guide_point_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        guidePoints.push({ id: pointId, x, y, size: size || 6, color: color || 'rgba(255, 165, 0, 0.9)', label: label || '' });
        return { success: true, id: pointId };
    },

    removeGuideElement: function(type, id) {
        let removed = false;
        if (type === 'line') {
            const index = guideLines.findIndex(l => l.id === id);
            if (index !== -1) { guideLines.splice(index, 1); removed = true; }
        } else if (type === 'box') {
            const index = guideBoxes.findIndex(b => b.id === id);
            if (index !== -1) { guideBoxes.splice(index, 1); removed = true; }
        } else if (type === 'point') {
            const index = guidePoints.findIndex(p => p.id === id);
            if (index !== -1) { guidePoints.splice(index, 1); removed = true; }
        }
        return { success: removed };
    },

    clearGuideLines: function() { guideLines = []; return { success: true }; },
    clearGuideBoxes: function() { guideBoxes = []; return { success: true }; },
    clearGuidePoints: function() { guidePoints = []; return { success: true }; },
    clearAllGuides: function() { guideLines = []; guideBoxes = []; guidePoints = []; return { success: true }; },

    toggleGuideDisplay: function(show) {
        showGuides = show !== undefined ? show : !showGuides;
        return { success: true, show: showGuides };
    },

    getGuideElements: function() {
        return { lines: [...guideLines], boxes: [...guideBoxes], points: [...guidePoints] };
    },

    loadGuideElements: function(data) {
        if (data.lines) guideLines = [...data.lines];
        if (data.boxes) guideBoxes = [...data.boxes];
        if (data.points) guidePoints = [...data.points];
        return { success: true };
    },

    // ==================== 救援管理 ====================

    addRescueTarget: function(x, y, waitTime, label) {
        rescueIdCounter++;
        const id = 'rescue_' + rescueIdCounter;
        rescueTargets.push({
            id: id,
            x: x || 0,
            y: y || 0,
            waitTime: waitTime || 7200,
            label: label || '待救援' + rescueIdCounter,
            status: 'waiting',
            timerStarted: false,
            timerStartTime: 0,
            elapsed: 0,
            rescueProgress: 0,
            discovered: false,
            discoveredTime: 0
        });
        return { success: true, id: id };
    },

    addRescueTargets: function(targets) {
        const results = [];
        (targets || []).forEach(t => {
            results.push(this.addRescueTarget(t.x, t.y, t.waitTime, t.label));
        });
        return { success: true, count: results.length, results: results };
    },

    removeRescueTarget: function(id) {
        const index = rescueTargets.findIndex(t => t.id === id);
        if (index === -1) return { success: false, error: 'Target not found' };
        rescueTargets.splice(index, 1);
        return { success: true };
    },

    startRescueTimer: function(id) {
        const target = rescueTargets.find(t => t.id === id);
        if (!target) return { success: false, error: 'Target not found' };
        if (target.status !== 'waiting') return { success: false, error: 'Target is not in waiting status' };
        target.timerStarted = true;
        target.timerStartTime = simTime;
        target.status = 'timing';
        return { success: true };
    },

    startAllRescueTimers: function() {
        let count = 0;
        rescueTargets.forEach(target => {
            if (target.status === 'waiting') {
                target.timerStarted = true;
                target.timerStartTime = simTime;
                target.status = 'timing';
                count++;
            }
        });
        return { success: true, count: count };
    },

    rescueTarget: function(id) {
        const target = rescueTargets.find(t => t.id === id);
        if (!target) return { success: false, error: 'Target not found' };
        if (target.status === 'expired' || target.status === 'rescued') return { success: false, error: 'Target already ' + target.status };
        target.status = 'rescued';
        return { success: true };
    },

    getRescueTargets: function() {
        return rescueTargets.map(t => ({
            id: t.id,
            x: t.x,
            y: t.y,
            waitTime: t.waitTime,
            label: t.label,
            status: t.status,
            timerStarted: t.timerStarted,
            elapsed: t.elapsed,
            remaining: t.status === 'timing' ? Math.max(0, t.waitTime - t.elapsed) : (t.status === 'waiting' ? t.waitTime : 0),
            rescueProgress: t.rescueProgress || 0,
            rescueDistance: CONFIG.rescue.distance,
            rescueTime: CONFIG.rescue.time
        }));
    },

    getRescueTarget: function(id) {
        const t = rescueTargets.find(t => t.id === id);
        if (!t) return null;
        return {
            id: t.id, x: t.x, y: t.y, waitTime: t.waitTime, label: t.label,
            status: t.status, timerStarted: t.timerStarted, elapsed: t.elapsed,
            remaining: t.status === 'timing' ? Math.max(0, t.waitTime - t.elapsed) : (t.status === 'waiting' ? t.waitTime : 0),
            rescueProgress: t.rescueProgress || 0,
            rescueDistance: CONFIG.rescue.distance,
            rescueTime: CONFIG.rescue.time
        };
    },

    clearRescueTargets: function() {
        rescueTargets = [];
        rescueIdCounter = 0;
        return { success: true };
    },

    // ==================== 打捞管理 ====================

    addSalvageItem: function(x, y, label) {
        salvageIdCounter++;
        const id = 'salvage_' + salvageIdCounter;
        salvageItems.push({
            id: id,
            x: x || 0,
            y: y || 0,
            label: label || '物资' + salvageIdCounter,
            status: 'available',
            salvageProgress: 0,
            discovered: false,
            discoveredTime: 0
        });
        return { success: true, id: id };
    },

    addSalvageItems: function(items) {
        const results = [];
        (items || []).forEach(t => {
            results.push(this.addSalvageItem(t.x, t.y, t.label));
        });
        return { success: true, count: results.length, results: results };
    },

    removeSalvageItem: function(id) {
        const index = salvageItems.findIndex(t => t.id === id);
        if (index === -1) return { success: false, error: 'Item not found' };
        salvageItems.splice(index, 1);
        return { success: true };
    },

    salvageItem: function(id) {
        const item = salvageItems.find(t => t.id === id);
        if (!item) return { success: false, error: 'Item not found' };
        if (item.status !== 'available') return { success: false, error: 'Item already salvaged' };
        item.status = 'salvaged';
        return { success: true };
    },

    getSalvageItems: function() {
        return salvageItems.map(t => ({
            id: t.id, x: t.x, y: t.y, label: t.label, status: t.status,
            salvageProgress: t.salvageProgress || 0,
            salvageDistance: CONFIG.salvage.distance,
            salvageTime: CONFIG.salvage.time
        }));
    },

    getSalvageItem: function(id) {
        const t = salvageItems.find(t => t.id === id);
        if (!t) return null;
        return {
            id: t.id, x: t.x, y: t.y, label: t.label, status: t.status,
            salvageProgress: t.salvageProgress || 0,
            salvageDistance: CONFIG.salvage.distance,
            salvageTime: CONFIG.salvage.time
        };
    },

    clearSalvageItems: function() {
        salvageItems = [];
        salvageIdCounter = 0;
        return { success: true };
    },

    setRescueDistance: function(distance) {
        if (typeof distance !== 'number' || distance <= 0) return { success: false, error: 'Invalid distance' };
        CONFIG.rescue.distance = distance;
        return { success: true, rescueDistance: CONFIG.rescue.distance };
    },

    getRescueDistance: function() {
        return { rescueDistance: CONFIG.rescue.distance };
    },

    setRescueTime: function(time) {
        if (typeof time !== 'number' || time <= 0) return { success: false, error: 'Invalid time' };
        CONFIG.rescue.time = time;
        return { success: true, rescueTime: CONFIG.rescue.time };
    },

    getRescueTime: function() {
        return { rescueTime: CONFIG.rescue.time };
    },

    setSalvageDistance: function(distance) {
        if (typeof distance !== 'number' || distance <= 0) return { success: false, error: 'Invalid distance' };
        CONFIG.salvage.distance = distance;
        return { success: true, salvageDistance: CONFIG.salvage.distance };
    },

    getSalvageDistance: function() {
        return { salvageDistance: CONFIG.salvage.distance };
    },

    setSalvageTime: function(time) {
        if (typeof time !== 'number' || time <= 0) return { success: false, error: 'Invalid time' };
        CONFIG.salvage.time = time;
        return { success: true, salvageTime: CONFIG.salvage.time };
    },

    getSalvageTime: function() {
        return { salvageTime: CONFIG.salvage.time };
    },

    // ==================== 仿真结束与统计 ====================

    endSimulation: function() {
        window.simulationStarted = false;
        return this.getStatistics();
    },

    getStatistics: function() {
        const rescueWaiting = rescueTargets.filter(t => t.status === 'waiting').length;
        const rescueTiming = rescueTargets.filter(t => t.status === 'timing').length;
        const rescueRescued = rescueTargets.filter(t => t.status === 'rescued').length;
        const rescueExpired = rescueTargets.filter(t => t.status === 'expired').length;
        const salvageAvailable = salvageItems.filter(t => t.status === 'available').length;
        const salvageSalvaged = salvageItems.filter(t => t.status === 'salvaged').length;
        const explorationPercent = calculateExplorationPercentage();

        const totalRescueTargets = rescueTargets.length;
        const totalSalvageItems = salvageItems.length;

        const rescueTargetStats = rescueTargets.map(t => ({
            id: t.id,
            label: t.label,
            status: t.status,
            discoveredTime: t.discovered ? Math.round(t.discoveredTime * 10) / 10 : null,
            waitTime: t.status === 'rescued' ? Math.round((t.rescueWaitTime || t.elapsed) * 10) / 10 : (t.status === 'timing' ? Math.round(t.elapsed * 10) / 10 : 0),
            rescueTime: t.status === 'rescued' ? Math.round(t.rescueProgress * 10) / 10 : 0,
            rescuedBy: t.rescuedBy || null
        }));

        const salvageItemStats = salvageItems.map(t => ({
            id: t.id,
            label: t.label,
            status: t.status,
            discoveredTime: t.discovered ? Math.round(t.discoveredTime * 10) / 10 : null,
            salvageTime: t.status === 'salvaged' ? Math.round(t.salvageProgress * 10) / 10 : 0,
            salvageWaitTime: t.status === 'salvaged' ? Math.round((t.salvageWaitTime || 0) * 10) / 10 : 0,
            salvagedBy: t.salvagedBy || null
        }));

        const usvStats = usvs.map(usv => ({
            id: usv.id,
            totalDistance: Math.round(usv.totalDistance * 10) / 10,
            rescueCount: usv.rescueCount,
            salvageCount: usv.salvageCount,
            rescueTime: Math.round(usv.rescueTime * 10) / 10,
            avgSpeed: usv.totalDistance > 0 ? Math.round(usv.totalDistance / simTime * 100) / 100 : 0,
            rescuedTargets: usv.rescuedTargets.map(t => ({
                label: t.label,
                time: Math.round(t.time * 10) / 10,
                waitTime: Math.round(t.waitTime * 10) / 10
            })),
            salvagedItems: usv.salvagedItems.map(t => ({
            label: t.label,
            time: Math.round(t.time * 10) / 10,
            waitTime: Math.round(t.waitTime * 10) / 10
        }))
        }));

        const uavStats = uavs.map(uav => ({
            id: uav.id,
            totalDistance: Math.round(uav.totalDistance * 10) / 10,
            isFlying: uav.isFlying,
            avgSpeed: uav.totalDistance > 0 && simTime > 0 ? Math.round(uav.totalDistance / simTime * 100) / 100 : 0
        }));

        const flyingUAVCount = uavs.filter(u => u.isFlying).length;

        return {
            simTime: Math.round(simTime * 10) / 10,
            simTimeFormatted: `${Math.floor(simTime / 60)}分${Math.floor(simTime % 60)}秒`,
            explorationPercent: explorationPercent,
            rescue: {
                total: totalRescueTargets,
                waiting: rescueWaiting,
                timing: rescueTiming,
                rescued: rescueRescued,
                expired: rescueExpired,
                rescueRate: totalRescueTargets > 0 ? Math.round(rescueRescued / totalRescueTargets * 1000) / 10 : 0,
                targets: rescueTargetStats
            },
            salvage: {
                total: totalSalvageItems,
                available: salvageAvailable,
                salvaged: salvageSalvaged,
                salvageRate: totalSalvageItems > 0 ? Math.round(salvageSalvaged / totalSalvageItems * 1000) / 10 : 0,
                items: salvageItemStats
            },
            usvStats: usvStats,
            uavStats: uavStats,
            flyingUAVCount: flyingUAVCount,
            totalDistance: Math.round(usvs.reduce((sum, u) => sum + u.totalDistance, 0) * 10) / 10,
            totalUAVDistance: Math.round(uavs.reduce((sum, u) => sum + u.totalDistance, 0) * 10) / 10,
            totalRescueTime: Math.round(usvs.reduce((sum, u) => sum + u.rescueTime, 0) * 10) / 10
        };
    },

    // ==================== 数据导出 ====================

    exportToJSON: function() {
        const data = this.getFullStatus();
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `simulation_data_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
        a.click();
        URL.revokeObjectURL(url);
    },

    exportScenario: function() {
        return {
            version: '2.0',
            timestamp: new Date().toISOString(),
            global: {
                boundaryPoints: boundaryPoints.map(p => ({ x: p.x, y: p.y })),
                simSpeed: CONFIG.simulationSpeed,
                fog: CONFIG.fog.enabled,
                usvMaxSpeed: CONFIG.usvMaxSpeed,
                uavMaxSpeed: CONFIG.uavMaxSpeed,
                minTurnRadius: CONFIG.usvPhysics.minTurnRadius,
                maxTurnRadius: CONFIG.usvPhysics.maxTurnRadius,
                usvDetectionRadius: CONFIG.fog.usvDetectionRadius,
                uavDetectionRadius: CONFIG.fog.uavDetectionRadius,
                rescueDistance: CONFIG.rescue.distance,
                rescueTime: CONFIG.rescue.time,
                salvageDistance: CONFIG.salvage.distance,
                salvageTime: CONFIG.salvage.time
            },
            usvs: usvs.map((usv, i) => ({
                id: i + 1,
                x: parseFloat(usv.position.x.toFixed(1)),
                y: parseFloat(usv.position.y.toFixed(1)),
                heading: Math.round((90 - usv.heading * 180 / Math.PI + 360) % 360),
                speed: parseFloat(usv.targetSpeed.toFixed(1)),
                drones: usv.maxDrones
            })),
            rescueTargets: rescueTargets.map(t => ({
                x: t.x, y: t.y, waitTime: t.waitTime, label: t.label
            })),
            salvageItems: salvageItems.map(t => ({
                x: t.x, y: t.y, label: t.label
            }))
        };
    }
};

window.SimulationAPI = SimulationAPI;

// ==================== 全局状态 ====================
let canvas, ctx;
let usvs = [];
let uavs = [];
let selectedEntity = null;
let simTime = 0;
let lastTime = Date.now();
let camera = { x: 0, y: 0, zoom: 1 };
let isDragging = false;
let lastMousePos = { x: 0, y: 0 };
let boundaryPoints = [
    { x: -500, y: 200 },
    { x: 500, y: 200 },
    { x: 500, y: 1200 },
    { x: -500, y: 1200 }
];

function getBoundaryAABB() {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    boundaryPoints.forEach(p => {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
    });
    return { minX, minY, maxX, maxY };
}

function getBoundaryMaxExtent() {
    const aabb = getBoundaryAABB();
    return Math.max(aabb.maxX - aabb.minX, aabb.maxY - aabb.minY);
}

function isPointInBoundary(px, py) {
    const pts = boundaryPoints;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const xi = pts[i].x, yi = pts[i].y;
        const xj = pts[j].x, yj = pts[j].y;
        if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) {
            inside = !inside;
        }
    }
    return inside;
}

function getRandomPointInBoundary() {
    const aabb = getBoundaryAABB();
    for (let attempt = 0; attempt < 100; attempt++) {
        const x = aabb.minX + Math.random() * (aabb.maxX - aabb.minX);
        const y = aabb.minY + Math.random() * (aabb.maxY - aabb.minY);
        if (isPointInBoundary(x, y)) return { x, y };
    }
    return { x: 0, y: 0 };
}

let guideLines = [];
let guideBoxes = [];
let guidePoints = [];
let showGuides = true;

let rescueTargets = [];
let salvageItems = [];
let rescueIdCounter = 0;
let salvageIdCounter = 0;

// 绘制模式
let drawMode = null; // 'point', 'line', 'box'
let drawStartPoint = null; // 线的起点或框的起点
let tempGuideElement = null; // 临时绘制元素

// ==================== Python后端连接配置 ====================
const BACKEND_CONFIG = {
    enabled: false,  // 禁用后端连接
    url: 'http://localhost:8000',
    updateInterval: 100
};

let backendConnected = false;

async function sendDataToBackend() {
    if (!BACKEND_CONFIG.enabled) return;
    
    try {
        const data = SimulationAPI.getFullStatus();
        await fetch(`${BACKEND_CONFIG.url}/api/update`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(data),
        });
        
        if (!backendConnected) {
            backendConnected = true;
            updateBackendStatus(true);
        }
    } catch (e) {
        if (backendConnected) {
            backendConnected = false;
            updateBackendStatus(false);
        }
    }
}

function updateBackendStatus(connected) {
    const dot = document.getElementById('status-dot');
    const text = document.getElementById('status-text');
    if (dot && text) {
        if (connected) {
            dot.style.background = '#22c55e';
            text.textContent = '后端: 已连接';
            text.style.color = '#22c55e';
        } else {
            dot.style.background = '#ef4444';
            text.textContent = '后端: 未连接';
            text.style.color = '#ef4444';
        }
    }
}

// ==================== 数据结构 ====================
class USV {
    constructor(id, x, y, initialSpeed = 0, initialHeading = 0) {
        this.id = id;
        const safeX = (typeof x === 'number' && !isNaN(x)) ? x : 0;
        const safeY = (typeof y === 'number' && !isNaN(y)) ? y : 0;
        const safeHeading = (typeof initialHeading === 'number' && !isNaN(initialHeading)) ? initialHeading : 0;
        const safeSpeed = (typeof initialSpeed === 'number' && !isNaN(initialSpeed)) ? initialSpeed : 0;
        
        this.position = { x: safeX, y: safeY };
        this.velocity = { x: 0, y: 0 };
        this.heading = safeHeading;
        this.angularVelocity = 0;
        this.speed = safeSpeed;
        this.targetSpeed = safeSpeed;
        this.targetHeading = safeHeading;
        this.rudderAngle = 0;
        this.targetRudderAngle = 0;
        this.droneCount = CONFIG.maxDronesPerUSV;
        this.maxDrones = CONFIG.maxDronesPerUSV;
        this.totalDistance = 0;
        this.rescueCount = 0;
        this.salvageCount = 0;
        this.rescueTime = 0;
        this.rescuedTargets = [];
        this.salvagedItems = [];
    }
}

class UAV {
    constructor(id, usvId = null) {
        this.id = id;
        this.usvId = usvId;
        this.position = { x: 0, y: 0 };
        this.velocity = { x: 0, y: 0 };
        this.heading = 0;
        this.speed = 0;
        this.targetSpeed = 0;
        this.targetHeading = this.heading;
        this.altitude = 3;
        this.targetAltitude = 50;
        this.isFlying = false;
        this.isLanding = false;
        this.landingUSV = null;
        this.totalDistance = 0;
    }
}

function initCanvas() {
    canvas = document.getElementById('simulation-canvas');
    ctx = canvas.getContext('2d');
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    canvas.addEventListener('mousedown', onMouseDown);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('wheel', onMouseWheel);
    canvas.addEventListener('click', onClick);
}

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}

function onMouseDown(e) {
    isDragging = true;
    lastMousePos = { x: e.clientX, y: e.clientY };
}

function onMouseMove(e) {
    if (isDragging) {
        const dx = e.clientX - lastMousePos.x;
        const dy = e.clientY - lastMousePos.y;
        camera.x -= dx / camera.zoom;
        camera.y += dy / camera.zoom;
        lastMousePos = { x: e.clientX, y: e.clientY };
    }
}

function onMouseUp() {
    isDragging = false;
}

function onMouseWheel(e) {
    e.preventDefault();
    const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
    camera.zoom = Math.max(0.01, Math.min(5, camera.zoom * zoomFactor));
}

function onClick(e) {
    if (drawMode) {
        handleCanvasClick(e);
        return;
    }
    
    const rect = canvas.getBoundingClientRect();
    const mouseX = (e.clientX - rect.left) / camera.zoom + camera.x - canvas.width / (2 * camera.zoom);
    const mouseY = -(e.clientY - rect.top) / camera.zoom + camera.y + canvas.height / (2 * camera.zoom);
    let nearestEntity = null;
    let nearestDist = Infinity;
    usvs.forEach(usv => {
        const dist = Math.hypot(usv.position.x - mouseX, usv.position.y - mouseY);
        if (dist < 40 && dist < nearestDist) {
            nearestDist = dist;
            nearestEntity = usv;
        }
    });
    uavs.forEach(uav => {
        const dist = Math.hypot(uav.position.x - mouseX, uav.position.y - mouseY);
        if (dist < 15 && dist < nearestDist) {
            nearestDist = dist;
            nearestEntity = uav;
        }
    });
    if (nearestEntity) {
        selectedEntity = nearestEntity;
        updateEntitySelect();
        updateControlPanel();
        return;
    }

    rescueTargets.forEach(target => {
        if (target.status !== 'waiting' && target.status !== 'timing') return;
        if (!target.discovered) return;
        const dist = Math.hypot(target.x - mouseX, target.y - mouseY);
        if (dist < 20 / camera.zoom) {
            if (target.status === 'waiting') {
                SimulationAPI.startRescueTimer(target.id);
            }
        }
    });
}

function initSimulation() {
    usvs.length = 0;
    uavs = [];
    boundaryPoints = [
        { x: -500, y: 200 },
        { x: 500, y: 200 },
        { x: 500, y: 1200 },
        { x: -500, y: 1200 }
    ];
    
    for (let i = 0; i < CONFIG.usvCount; i++) {
        const angle = (i / CONFIG.usvCount) * Math.PI * 2;
        const radius = 100;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        const heading = angle + Math.PI / 2;
        const usv = new USV(`USV-${i + 1}`, x, y, 0, heading);
        usvs.push(usv);
    }
    let uavId = 1;
    usvs.forEach(usv => {
        for (let i = 0; i < usv.droneCount; i++) {
            const uav = new UAV(`UAV-${uavId++}`, usv.id);
            uav.position = { ...usv.position };
            uav.heading = usv.heading;
            uavs.push(uav);
        }
    });
    updateEntitySelect();
    setupDataPanelEvents();
    updateDataPanel();
    updateStatusBar();
    if (usvs.length > 0) {
        selectedEntity = usvs[0];
        updateControlPanel();
    }
}

function updatePhysics(dt) {
    const timeScale = CONFIG.simulationSpeed;
    let effectiveDt = dt * timeScale;
    
    // 安全检查：确保 effectiveDt 是有效数字
    if (!isFinite(effectiveDt) || isNaN(effectiveDt)) {
        effectiveDt = 0.016; // 使用默认帧率
    }
    
    const physics = CONFIG.usvPhysics;
    
    usvs.forEach(usv => {
        // 确保位置是有效数字
        if (!isFinite(usv.position.x) || !isFinite(usv.position.y)) {
            console.warn('Invalid USV position detected, resetting:', usv.id);
            usv.position.x = 0;
            usv.position.y = 0;
        }
        
        // 确保 heading 是有效数字
        if (!isFinite(usv.heading)) {
            console.warn('Invalid USV heading detected, resetting:', usv.id);
            usv.heading = 0;
        }
        if (!isFinite(usv.targetHeading)) {
            usv.targetHeading = 0;
        }
        
        if (usv.waypointMode && usv.waypoints && usv.waypoints.length > 0) {
            const currentWP = usv.waypoints[usv.currentWaypointIndex];
            if (currentWP) {
                const dx = currentWP.x - usv.position.x;
                const dy = currentWP.y - usv.position.y;
                const distToWP = Math.hypot(dx, dy);
                
                if (distToWP < 5) {
                    usv.currentWaypointIndex++;
                    if (usv.currentWaypointIndex >= usv.waypoints.length) {
                        usv.currentWaypointIndex = 0;
                    }
                } else {
                    usv.targetHeading = Math.atan2(dy, dx);
                    if (currentWP.speed !== undefined) {
                        usv.targetSpeed = currentWP.speed;
                    }
                }
            }
        }
        
        const speedRatio = Math.max(0.1, usv.speed / CONFIG.usvMaxSpeed);
        
        let headingDiff = usv.targetHeading - usv.heading;
        while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
        while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
        
        const desiredRudder = Math.sign(headingDiff) * Math.min(
            Math.abs(headingDiff),
            physics.maxRudderAngle
        );
        usv.targetRudderAngle = desiredRudder;
        
        const rudderDiff = usv.targetRudderAngle - usv.rudderAngle;
        usv.rudderAngle += rudderDiff * Math.min(1, effectiveDt * physics.rudderSpeed);
        
        const turnRadius = physics.minTurnRadius + (physics.maxTurnRadius - physics.minTurnRadius) * speedRatio;
        const maxTurnRateAtSpeed = turnRadius > 0.01 ? usv.speed / turnRadius : 0;
        const desiredAngularVelocity = Math.sign(usv.rudderAngle) * Math.min(
            Math.abs(usv.rudderAngle) / physics.maxRudderAngle * maxTurnRateAtSpeed,
            maxTurnRateAtSpeed
        );
        
        const angularAccel = (desiredAngularVelocity - usv.angularVelocity) * 2;
        usv.angularVelocity += angularAccel * effectiveDt;
        
        usv.angularVelocity *= physics.inertia;
        
        usv.heading += usv.angularVelocity * effectiveDt;
        
        // 确保 heading 更新后仍然是有效数字
        if (!isFinite(usv.heading)) {
            console.warn(`[updatePhysics] ${usv.id} heading became NaN, resetting`);
            usv.heading = 0;
        }
        
        while (usv.heading > Math.PI) usv.heading -= Math.PI * 2;
        while (usv.heading < -Math.PI) usv.heading += Math.PI * 2;
        
        const speedDiff = usv.targetSpeed - usv.speed;
        if (speedDiff > 0) {
            usv.speed += speedDiff * Math.min(1, effectiveDt * physics.acceleration / 10);
        } else {
            usv.speed += speedDiff * Math.min(1, effectiveDt * physics.deceleration / 10);
        }
        
        const drag = usv.speed * usv.speed * physics.dragCoefficient;
        usv.speed = Math.max(0, usv.speed - drag * effectiveDt);
        
        usv.speed = Math.min(usv.speed, CONFIG.usvMaxSpeed);
        
        usv.velocity.x = Math.cos(usv.heading) * usv.speed;
        usv.velocity.y = Math.sin(usv.heading) * usv.speed;
        
        // 确保 velocity 不是 NaN
        if (!isFinite(usv.velocity.x)) usv.velocity.x = 0;
        if (!isFinite(usv.velocity.y)) usv.velocity.y = 0;
        
        const newX = usv.position.x + usv.velocity.x * effectiveDt;
        const newY = usv.position.y + usv.velocity.y * effectiveDt;
        
        // 检查并修复位置
        if (isFinite(newX)) {
            usv.position.x = newX;
        } else {
            console.warn(`[updatePhysics] ${usv.id} x position is NaN, resetting to 0`);
            usv.position.x = 0;
        }
        
        if (isFinite(newY)) {
            usv.position.y = newY;
        } else {
            console.warn(`[updatePhysics] ${usv.id} y position is NaN, resetting to 0`);
            usv.position.y = 0;
        }

        usv.totalDistance += usv.speed * effectiveDt;
    });
    
    uavs.forEach(uav => {
        if (uav.waypointMode && uav.waypoints && uav.waypoints.length > 0 && uav.isFlying) {
            const currentWP = uav.waypoints[uav.currentWaypointIndex];
            if (currentWP) {
                const dx = currentWP.x - uav.position.x;
                const dy = currentWP.y - uav.position.y;
                const distToWP = Math.hypot(dx, dy);
                
                if (distToWP < 5) {
                    uav.currentWaypointIndex++;
                    if (uav.currentWaypointIndex >= uav.waypoints.length) {
                        uav.currentWaypointIndex = 0;
                    }
                } else {
                    uav.targetHeading = Math.atan2(dy, dx);
                    if (currentWP.altitude !== undefined) {
                        uav.targetAltitude = currentWP.altitude;
                    }
                    if (currentWP.speed !== undefined) {
                        uav.targetSpeed = currentWP.speed;
                    }
                }
            }
        }
        
        if (!uav.isFlying && !uav.isLanding) {
            if (uav.usvId) {
                const usv = usvs.find(u => u.id === uav.usvId);
                if (usv) {
                    uav.position = { ...usv.position };
                    uav.heading = usv.heading;
                }
            }
        } else if (uav.isLanding) {
            const usv = usvs.find(u => u.id === uav.landingUSV);
            if (usv) {
                const dx = usv.position.x - uav.position.x;
                const dy = usv.position.y - uav.position.y;
                const dist = Math.hypot(dx, dy);
                if (dist > 5) {
                    uav.targetHeading = Math.atan2(dy, dx);
                    uav.targetSpeed = 20;
                } else {
                    uav.targetSpeed = 0;
                    uav.targetAltitude = 3;
                    if (uav.altitude <= 3.5) {
                        uav.isLanding = false;
                        uav.isFlying = false;
                        uav.usvId = uav.landingUSV;
                        uav.landingUSV = null;
                    }
                }
            }
            uav.altitude += (uav.targetAltitude - uav.altitude) * Math.min(1, effectiveDt * 0.8);
            updateUAVMovement(uav, effectiveDt);
        } else {
            uav.altitude += (uav.targetAltitude - uav.altitude) * Math.min(1, effectiveDt * 0.8);
            updateUAVMovement(uav, effectiveDt);
        }
    });

    rescueTargets.forEach(target => {
        if (target.status === 'timing') {
            target.elapsed = simTime - target.timerStartTime;
            if (target.elapsed >= target.waitTime) {
                target.status = 'expired';
            }
        }
        if (isPointExplored(target.x, target.y) && !target.discovered) {
            target.discovered = true;
            target.discoveredTime = simTime;
        }
        if (target.status === 'timing' && target.discovered) {
            const nearUsv = usvs.find(usv =>
                Math.hypot(usv.position.x - target.x, usv.position.y - target.y) < CONFIG.rescue.distance
            );
            if (nearUsv) {
                target.rescueProgress += effectiveDt;
                nearUsv.rescueTime += effectiveDt;
                if (target.rescueProgress >= CONFIG.rescue.time) {
                    target.status = 'rescued';
                    target.rescuedBy = nearUsv.id;
                    target.rescueWaitTime = target.elapsed;
                    nearUsv.rescueCount++;
                    nearUsv.rescuedTargets.push({
                        targetId: target.id,
                        label: target.label,
                        time: target.rescueProgress,
                        waitTime: target.elapsed
                    });
                }
            } else {
                if (target.rescueProgress > 0) {
                    target.rescueProgress = 0;
                    target.status = 'waiting';
                    target.timerStarted = false;
                    target.timerStartTime = 0;
                    target.elapsed = 0;
                }
            }
        }
    });

    salvageItems.forEach(item => {
        if (isPointExplored(item.x, item.y) && !item.discovered) {
            item.discovered = true;
            item.discoveredTime = simTime;
        }
        if (item.status === 'available' && item.discovered) {
            const nearUsv = usvs.find(usv =>
                Math.hypot(usv.position.x - item.x, usv.position.y - item.y) < CONFIG.salvage.distance
            );
            if (nearUsv) {
                item.salvageProgress += effectiveDt;
                if (item.salvageProgress >= CONFIG.salvage.time) {
                    item.status = 'salvaged';
                    item.salvagedBy = nearUsv.id;
                    item.salvageWaitTime = simTime - item.discoveredTime;
                    nearUsv.salvageCount++;
                    nearUsv.salvagedItems.push({
                        itemId: item.id,
                        label: item.label,
                        time: item.salvageProgress,
                        waitTime: simTime - item.discoveredTime
                    });
                }
            }
        }
    });
}

function updateUAVMovement(uav, dt) {
    uav.speed += (uav.targetSpeed - uav.speed) * Math.min(1, dt * 0.8);
    let headingDiff = uav.targetHeading - uav.heading;
    while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
    while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
    uav.heading += headingDiff * Math.min(1, dt * CONFIG.uavTurnRate);
    if (!isFinite(uav.heading)) uav.heading = 0;
    uav.velocity.x = Math.cos(uav.heading) * uav.speed;
    uav.velocity.y = Math.sin(uav.heading) * uav.speed;
    if (!isFinite(uav.velocity.x)) uav.velocity.x = 0;
    if (!isFinite(uav.velocity.y)) uav.velocity.y = 0;
    const newX = uav.position.x + uav.velocity.x * dt;
    const newY = uav.position.y + uav.velocity.y * dt;
    uav.position.x = isFinite(newX) ? newX : uav.position.x;
    uav.position.y = isFinite(newY) ? newY : uav.position.y;
    if (uav.isFlying) uav.totalDistance += uav.speed * dt;
}

function render() {
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, '#0284c7');
    gradient.addColorStop(0.5, '#0369a1');
    gradient.addColorStop(1, '#075985');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(camera.zoom, -camera.zoom);
    ctx.translate(-camera.x, -camera.y);
    drawGrid();
    drawBounds();
    drawFog();
    drawGuideElements();
    drawTempElements();
    usvs.forEach(usv => drawUSV(usv));
    uavs.forEach(uav => drawUAV(uav));
    drawRescueAndSalvage();
    ctx.restore();
}

function drawGrid() {
    const gridSize = 50;
    const visibleWidth = canvas.width / camera.zoom;
    const visibleHeight = canvas.height / camera.zoom;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 1 / camera.zoom;
    const startX = Math.floor((camera.x - visibleWidth / 2) / gridSize);
    const endX = Math.ceil((camera.x + visibleWidth / 2) / gridSize);
    const startY = Math.floor((camera.y - visibleHeight / 2) / gridSize);
    const endY = Math.ceil((camera.y + visibleHeight / 2) / gridSize);
    ctx.beginPath();
    for (let x = startX; x <= endX; x++) {
        const gridPosX = x * gridSize;
        ctx.moveTo(gridPosX, startY * gridSize);
        ctx.lineTo(gridPosX, endY * gridSize);
    }
    for (let y = startY; y <= endY; y++) {
        const gridPosY = y * gridSize;
        ctx.moveTo(startX * gridSize, gridPosY);
        ctx.lineTo(endX * gridSize, gridPosY);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.5)';
    ctx.beginPath();
    ctx.arc(0, 0, 5 / camera.zoom, 0, Math.PI * 2);
    ctx.fill();
}

function drawBounds() {
    if (!boundaryPoints || boundaryPoints.length < 3) return;
    
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.8)';
    ctx.lineWidth = 3 / camera.zoom;
    ctx.setLineDash([10 / camera.zoom, 5 / camera.zoom]);
    ctx.beginPath();
    ctx.moveTo(boundaryPoints[0].x, boundaryPoints[0].y);
    for (let i = 1; i < boundaryPoints.length; i++) {
        ctx.lineTo(boundaryPoints[i].x, boundaryPoints[i].y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
}

function drawText(text, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, -1);
    ctx.fillText(text, 0, 0);
    ctx.restore();
}

function drawGuideElements() {
    if (!showGuides) return;
    
    const zoomFactor = camera.zoom;
    
    // 绘制辅助框
    guideBoxes.forEach(box => {
        ctx.save();
        
        if (box.fill) {
            ctx.fillStyle = box.color;
            ctx.fillRect(box.x, box.y, box.width, box.height);
        }
        
        ctx.strokeStyle = box.color;
        ctx.lineWidth = (box.lineWidth || 2) / zoomFactor;
        ctx.strokeRect(box.x, box.y, box.width, box.height);
        
        if (box.label) {
            ctx.fillStyle = box.color;
            ctx.font = `${14 / zoomFactor}px Arial`;
            drawText(box.label, box.x, box.y - 5);
        }
        
        ctx.restore();
    });
    
    // 绘制辅助线
    guideLines.forEach(line => {
        ctx.save();
        ctx.strokeStyle = line.color;
        ctx.lineWidth = line.lineWidth / zoomFactor;
        ctx.beginPath();
        ctx.moveTo(line.x1, line.y1);
        ctx.lineTo(line.x2, line.y2);
        ctx.stroke();
        
        if (line.label) {
            ctx.fillStyle = line.color;
            ctx.font = `${14 / zoomFactor}px Arial`;
            drawText(line.label, (line.x1 + line.x2) / 2, (line.y1 + line.y2) / 2 - 5);
        }
        
        ctx.restore();
    });
    
    // 绘制辅助点
    guidePoints.forEach(point => {
        ctx.save();
        ctx.fillStyle = point.color;
        ctx.beginPath();
        ctx.arc(point.x, point.y, point.size / zoomFactor, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1 / zoomFactor;
        ctx.stroke();
        
        if (point.label) {
            ctx.fillStyle = point.color;
            ctx.font = `${14 / zoomFactor}px Arial`;
            drawText(point.label, point.x + 8, point.y - 5);
        }
        
        ctx.restore();
    });
}

// ==================== 简洁版无人艇绘制 ====================
function drawUSV(usv) {
    ctx.save();
    ctx.translate(usv.position.x, usv.position.y);
    ctx.rotate(usv.heading);
    const isSelected = selectedEntity === usv;
    const size = 30;
    const widthRatio = 0.35;
    const physics = CONFIG.usvPhysics;
    
    if (isSelected && usv.speed > 0.5 && Math.abs(usv.rudderAngle) > 0.05) {
        const turnDirection = Math.sign(usv.rudderAngle);
        const speedRatio = Math.max(0.2, usv.speed / CONFIG.usvMaxSpeed);
        const turnRadius = physics.minTurnRadius + (physics.maxTurnRadius - physics.minTurnRadius) * speedRatio;
        
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.3)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        
        ctx.save();
        ctx.translate(0, turnDirection * turnRadius);
        ctx.arc(0, 0, turnRadius, Math.PI / 2, Math.PI / 2 - Math.PI / 2 * turnDirection, turnDirection < 0);
        ctx.stroke();
        ctx.restore();
        
        ctx.setLineDash([]);
    }
    
    const hullGradient = ctx.createLinearGradient(-size, 0, size, 0);
    hullGradient.addColorStop(0, '#1e293b');
    hullGradient.addColorStop(0.3, '#334155');
    hullGradient.addColorStop(0.5, '#475569');
    hullGradient.addColorStop(0.7, '#475569');
    hullGradient.addColorStop(1, '#1e293b');
    
    ctx.fillStyle = hullGradient;
    ctx.strokeStyle = isSelected ? '#fbbf24' : '#0f172a';
    ctx.lineWidth = isSelected ? 3 : 2;
    
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.quadraticCurveTo(size * 0.5, size * widthRatio, 0, size * widthRatio * 0.9);
    ctx.quadraticCurveTo(-size * 0.5, size * widthRatio * 0.8, -size * 0.7, size * widthRatio * 0.6);
    ctx.lineTo(-size * 0.7, -size * widthRatio * 0.6);
    ctx.quadraticCurveTo(-size * 0.5, -size * widthRatio * 0.8, 0, -size * widthRatio * 0.9);
    ctx.quadraticCurveTo(size * 0.5, -size * widthRatio, size, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    
    ctx.save();
    ctx.translate(-size * 0.5, 0);
    ctx.rotate(usv.rudderAngle);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-size * 0.1, 0);
    ctx.lineTo(-size * 0.25, 0);
    ctx.stroke();
    
    if (Math.abs(usv.rudderAngle) > 0.05) {
        ctx.strokeStyle = usv.rudderAngle > 0 ? '#22c55e' : '#ef4444';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-size * 0.1, 0);
        ctx.lineTo(-size * 0.25, 0);
        ctx.stroke();
    }
    ctx.restore();
    
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${9 / camera.zoom}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawText(usv.id.split('-')[1], -size * 0.15, 0);
    
    if (usv.speed > 0.5) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(-size * 0.6, 0);
        ctx.lineTo(-size * 0.6 - usv.speed * 3, 0);
        ctx.stroke();
        ctx.setLineDash([]);
    }
    
    if (usv.droneCount > 0) {
        ctx.fillStyle = '#f59e0b';
        ctx.font = `bold ${11 / camera.zoom}px Arial`;
        ctx.textAlign = 'center';
        drawText(`🚁${usv.droneCount}`, size * 0.1, -size - 15);
    }
    
    if (isSelected) {
        const rudderDeg = (usv.rudderAngle * 180 / Math.PI).toFixed(1);
        const angularVelDeg = (usv.angularVelocity * 180 / Math.PI).toFixed(1);
        
        ctx.fillStyle = '#64748b';
        ctx.font = `${9 / camera.zoom}px Arial`;
        ctx.textAlign = 'center';
        drawText(`舵角: ${rudderDeg}°`, 0, -size - 30);
        drawText(`转角速度: ${angularVelDeg}°/s`, 0, -size - 45);
    }
    
    ctx.restore();
}

// ==================== 四旋翼无人机绘制（缩小版） ====================
function drawUAV(uav) {
    ctx.save();
    ctx.translate(uav.position.x, uav.position.y);
    ctx.rotate(uav.heading);
    const isSelected = selectedEntity === uav;
    const size = 3; // 缩小到0.2倍（原15）
    
    // 飞行时的上下浮动
    const bobOffset = uav.isFlying ? Math.sin(Date.now() * 0.005) * 2 : 0;
    ctx.translate(0, bobOffset);
    
    // === 四旋翼机臂 ===
    const armLength = size * 1.5;
    ctx.strokeStyle = '#374151';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-armLength, -armLength);
    ctx.lineTo(armLength, armLength);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-armLength, armLength);
    ctx.lineTo(armLength, -armLength);
    ctx.stroke();
    
    // === 电机座 ===
    const motorPositions = [
        { x: -armLength, y: -armLength },
        { x: armLength, y: -armLength },
        { x: -armLength, y: armLength },
        { x: armLength, y: armLength }
    ];
    
    motorPositions.forEach(pos => {
        ctx.fillStyle = '#1f2937';
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, size * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#4b5563';
        ctx.lineWidth = 1;
        ctx.stroke();
    });
    
    // === 旋转的螺旋桨 ===
    if (uav.isFlying) {
        const propSpeed = Date.now() * 0.02;
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)';
        ctx.lineWidth = 1.5;
        
        motorPositions.forEach((pos, i) => {
            ctx.save();
            ctx.translate(pos.x, pos.y);
            ctx.rotate(propSpeed * (i % 2 === 0 ? 1 : -1));
            
            ctx.beginPath();
            ctx.ellipse(size * 0.4, 0, size * 0.5, size * 0.15, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.ellipse(-size * 0.4, 0, size * 0.5, size * 0.15, 0, 0, Math.PI * 2);
            ctx.stroke();
            
            ctx.restore();
        });
        
        // 螺旋桨阴影效果
        ctx.fillStyle = 'rgba(251, 191, 36, 0.2)';
        motorPositions.forEach(pos => {
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, size * 0.6, 0, Math.PI * 2);
            ctx.fill();
        });
    }
    
    // === 机身主体 ===
    const bodyGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 0.6);
    bodyGradient.addColorStop(0, uav.isFlying ? '#fbbf24' : '#8b5cf6');
    bodyGradient.addColorStop(1, uav.isFlying ? '#d97706' : '#6d28d9');
    
    ctx.fillStyle = bodyGradient;
    ctx.strokeStyle = isSelected ? '#ffffff' : (uav.isFlying ? '#f59e0b' : '#7c3aed');
    ctx.lineWidth = 1;
    
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    
    // 机身细节
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.15, 0, Math.PI * 2);
    ctx.fill();
    
    // 指示灯
    if (uav.isFlying) {
        ctx.fillStyle = '#ef4444';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(size * 0.2, 0, size * 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    }
    
    // === 机头方向指示 ===
    ctx.strokeStyle = uav.isFlying ? '#f59e0b' : '#8b5cf6';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.7, 0);
    ctx.stroke();
    
    // === 高度指示 ===
    if (uav.isFlying) {
        ctx.fillStyle = '#f59e0b';
        ctx.font = `${8 / camera.zoom}px Arial`;
        ctx.textAlign = 'center';
        drawText(`${uav.altitude.toFixed(0)}m`, 0, -armLength - 5);
        
        ctx.fillStyle = '#10b981';
        drawText('FLYING', 0, armLength + 5);
    } else {
        ctx.font = `${8 / camera.zoom}px Arial`;
        ctx.fillStyle = '#8b5cf6';
        ctx.textAlign = 'center';
        drawText('DOCKED', 0, armLength + 5);
    }
    
    // === 速度矢量 ===
    if (uav.isFlying && uav.speed > 0.5) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(size * 0.7, 0);
        ctx.lineTo(size * 0.7 + uav.speed * 1, 0);
        ctx.stroke();
        ctx.setLineDash([]);
    }
    
    // === 选中效果 ===
    if (isSelected) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.arc(0, 0, armLength + size * 0.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
    }
    
    ctx.restore();
}

function drawRescueAndSalvage() {
    rescueTargets.forEach(target => {
        if (target.status === 'rescued') return;
        if (!target.discovered) return;

        ctx.save();
        ctx.translate(target.x, target.y);

        const isTiming = target.status === 'timing';
        const remaining = isTiming ? Math.max(0, target.waitTime - target.elapsed) : target.waitTime;
        const urgency = isTiming ? remaining / target.waitTime : 1;

        ctx.fillStyle = isTiming
            ? `rgba(239, 68, 68, ${0.3 + 0.7 * (1 - urgency)})`
            : 'rgba(239, 68, 68, 0.3)';
        ctx.strokeStyle = isTiming ? '#ef4444' : '#f87171';
        ctx.lineWidth = 2 / camera.zoom;
        ctx.beginPath();
        ctx.arc(0, 0, 12 / camera.zoom, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (isTiming) {
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 3 / camera.zoom;
            ctx.beginPath();
            ctx.arc(0, 0, 12 / camera.zoom, Math.PI / 2, Math.PI / 2 + Math.PI * 2 * urgency, false);
            ctx.stroke();
        }

        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${10 / camera.zoom}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawText('🧑', 0, 0);

        ctx.fillStyle = isTiming ? '#ef4444' : '#f87171';
        ctx.font = `bold ${9 / camera.zoom}px Arial`;
        ctx.textAlign = 'center';
        const timeStr = isTiming
            ? `${Math.ceil(remaining)}s`
            : `${target.waitTime}s`;
        drawText(timeStr, 0, -18 / camera.zoom);

        if (target.label) {
            ctx.fillStyle = '#fbbf24';
            ctx.font = `${8 / camera.zoom}px Arial`;
            drawText(target.label, 0, 18 / camera.zoom);
        }

        if (target.rescueProgress > 0 && target.status !== 'rescued') {
            const progressRatio = Math.min(target.rescueProgress / CONFIG.rescue.time, 1);
            const barWidth = 30 / camera.zoom;
            const barHeight = 4 / camera.zoom;
            const barY = -28 / camera.zoom;

            ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
            ctx.fillRect(-barWidth / 2, barY, barWidth, barHeight);

            ctx.fillStyle = '#22c55e';
            ctx.fillRect(-barWidth / 2, barY, barWidth * progressRatio, barHeight);

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
            ctx.lineWidth = 0.5 / camera.zoom;
            ctx.strokeRect(-barWidth / 2, barY, barWidth, barHeight);

            ctx.fillStyle = '#ffffff';
            ctx.font = `bold ${7 / camera.zoom}px Arial`;
            ctx.textAlign = 'center';
            drawText(`${Math.floor(target.rescueProgress)}s/${CONFIG.rescue.time}s`, 0, barY - 4 / camera.zoom);
        }

        ctx.restore();
    });

    salvageItems.forEach(item => {
        if (item.status !== 'available') return;
        if (!item.discovered) return;

        ctx.save();
        ctx.translate(item.x, item.y);

        ctx.fillStyle = 'rgba(34, 197, 94, 0.3)';
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 2 / camera.zoom;

        const s = 10 / camera.zoom;
        ctx.fillRect(-s, -s, s * 2, s * 2);
        ctx.strokeRect(-s, -s, s * 2, s * 2);

        ctx.fillStyle = '#ffffff';
        ctx.font = `${10 / camera.zoom}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawText('📦', 0, 0);

        if (item.label) {
            ctx.fillStyle = '#22c55e';
            ctx.font = `${8 / camera.zoom}px Arial`;
            drawText(item.label, 0, 16 / camera.zoom);
        }

        if (item.salvageProgress > 0) {
            const progressRatio = Math.min(item.salvageProgress / CONFIG.salvage.time, 1);
            const barWidth = 30 / camera.zoom;
            const barHeight = 4 / camera.zoom;
            const barY = -18 / camera.zoom;

            ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
            ctx.fillRect(-barWidth / 2, barY, barWidth, barHeight);

            ctx.fillStyle = '#3b82f6';
            ctx.fillRect(-barWidth / 2, barY, barWidth * progressRatio, barHeight);

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
            ctx.lineWidth = 0.5 / camera.zoom;
            ctx.strokeRect(-barWidth / 2, barY, barWidth, barHeight);

            ctx.fillStyle = '#ffffff';
            ctx.font = `bold ${7 / camera.zoom}px Arial`;
            ctx.textAlign = 'center';
            drawText(`${Math.floor(item.salvageProgress)}s/${CONFIG.salvage.time}s`, 0, barY - 4 / camera.zoom);
        }

        ctx.restore();
    });
}

let lastBackendUpdate = 0;

function animate() {
    requestAnimationFrame(animate);
    const now = Date.now();
    
    let dt = (now - lastTime) / 1000;
    
    if (!isFinite(dt) || isNaN(dt) || dt <= 0 || dt > 1) {
        dt = 0.016;
    }
    
    dt = Math.min(dt, 0.1);
    
    lastTime = now;
    simTime += dt * CONFIG.simulationSpeed;
    updatePhysics(dt);
    updateExploration();
    render();
    updateDataPanel();
    updateStatusBar();
    
    if (now - lastBackendUpdate > BACKEND_CONFIG.updateInterval) {
        sendDataToBackend();
        lastBackendUpdate = now;
    }
}

function updateEntitySelect() {
    const select = document.getElementById('entity-select');
    select.innerHTML = '';
    usvs.forEach(usv => {
        const option = document.createElement('option');
        option.value = usv.id;
        option.textContent = `🚢 ${usv.id}`;
        if (selectedEntity && selectedEntity.id === usv.id) option.selected = true;
        select.appendChild(option);
    });
    uavs.filter(uav => uav.isFlying).forEach(uav => {
        const option = document.createElement('option');
        option.value = uav.id;
        option.textContent = `🚁 ${uav.id}`;
        if (selectedEntity && selectedEntity.id === uav.id) option.selected = true;
        select.appendChild(option);
    });
}

function updateControlPanel() {
    const droneControls = document.getElementById('drone-controls');
    const usvDroneControls = document.getElementById('usv-drone-controls');
    const launchBtn = document.getElementById('launch-btn');
    const landBtn = document.getElementById('land-btn');
    const speedSlider = document.getElementById('speed-slider');
    if (!selectedEntity) return;
    
    const maxSpeed = selectedEntity instanceof UAV ? CONFIG.uavMaxSpeed : CONFIG.usvMaxSpeed;
    speedSlider.max = maxSpeed;
    speedSlider.value = selectedEntity.targetSpeed;
    document.getElementById('speed-value').textContent = selectedEntity.targetSpeed.toFixed(1) + ' m/s';
    
    const headingDeg = (90 - selectedEntity.targetHeading * 180 / Math.PI + 360) % 360;
    document.getElementById('heading-slider').value = headingDeg;
    document.getElementById('heading-value').textContent = Math.round(headingDeg) + '°';
    
    if (selectedEntity instanceof UAV) {
        droneControls.style.display = 'block';
        usvDroneControls.style.display = 'none';
        document.getElementById('altitude-slider').value = selectedEntity.targetAltitude;
        document.getElementById('altitude-value').textContent = selectedEntity.targetAltitude + ' m';
        if (selectedEntity.isFlying) {
            launchBtn.style.display = 'none';
            landBtn.style.display = 'block';
        } else {
            launchBtn.style.display = 'block';
            landBtn.style.display = 'none';
        }
    } else {
        droneControls.style.display = 'none';
        usvDroneControls.style.display = 'block';
    }
}

function setupDataPanelEvents() {
    const usvContainer = document.getElementById('usv-data');
    const uavContainer = document.getElementById('uav-data');
    
    usvContainer.addEventListener('click', (e) => {
        const row = e.target.closest('tr');
        if (row && row.dataset.entityId) {
            selectEntityById(row.dataset.entityId);
        }
    });
    
    uavContainer.addEventListener('click', (e) => {
        const row = e.target.closest('tr');
        if (row && row.dataset.entityId) {
            selectEntityById(row.dataset.entityId);
        }
    });
}

function updateDataPanel() {
    const usvContainer = document.getElementById('usv-data');
    const uavContainer = document.getElementById('uav-data');
    const rescueContainer = document.getElementById('rescue-data');
    const salvageContainer = document.getElementById('salvage-data');
    
    if (!usvContainer || !uavContainer) return;
    
    usvContainer.innerHTML = '';
    uavContainer.innerHTML = '';
    if (rescueContainer) rescueContainer.innerHTML = '';
    if (salvageContainer) salvageContainer.innerHTML = '';
    
    usvs.forEach(usv => {
        const row = document.createElement('tr');
        row.dataset.entityId = usv.id;
        if (selectedEntity === usv) row.classList.add('selected');
        const headingDeg = (90 - usv.heading * 180 / Math.PI + 360) % 360;
        row.innerHTML = `
            <td>🚢 ${usv.id}</td>
            <td>${usv.position.x.toFixed(1)}m</td>
            <td>${usv.position.y.toFixed(1)}m</td>
            <td>${usv.speed.toFixed(1)}m/s</td>
            <td>${Math.round(headingDeg)}°</td>
            <td>${usv.droneCount}/${usv.maxDrones}</td>
        `;
        usvContainer.appendChild(row);
    });
    
    uavs.filter(uav => uav.isFlying).forEach(uav => {
        const row = document.createElement('tr');
        row.dataset.entityId = uav.id;
        if (selectedEntity === uav) row.classList.add('selected');
        const headingDeg = (90 - uav.heading * 180 / Math.PI + 360) % 360;
        const statusText = uav.isFlying ? '✈️ 飞行' : '🔒 待命';
        row.innerHTML = `
            <td>🚁 ${uav.id}</td>
            <td>${uav.position.x.toFixed(1)}m</td>
            <td>${uav.position.y.toFixed(1)}m</td>
            <td>${uav.altitude.toFixed(0)}m</td>
            <td>${uav.speed.toFixed(1)}m/s</td>
            <td>${statusText}</td>
        `;
        uavContainer.appendChild(row);
    });

    if (rescueContainer) {
        rescueTargets.forEach(target => {
            const row = document.createElement('tr');
            const statusMap = { waiting: '⏳ 等待', timing: '🔴 计时', rescued: '✅ 已救', expired: '❌ 超时' };
            const remaining = target.status === 'timing' ? Math.max(0, target.waitTime - target.elapsed) : (target.status === 'waiting' ? target.waitTime : 0);
            row.innerHTML = `
                <td>🧑 ${target.label}</td>
                <td>${target.x.toFixed(0)}</td>
                <td>${target.y.toFixed(0)}</td>
                <td>${Math.ceil(remaining)}</td>
                <td>${statusMap[target.status] || target.status}</td>
            `;
            rescueContainer.appendChild(row);
        });
    }

    if (salvageContainer) {
        salvageItems.forEach(item => {
            const row = document.createElement('tr');
            const statusMap = { available: '📦 待捞', salvaged: '✅ 已捞' };
            row.innerHTML = `
                <td>📦 ${item.label}</td>
                <td>${item.x.toFixed(0)}</td>
                <td>${item.y.toFixed(0)}</td>
                <td>${statusMap[item.status] || item.status}</td>
            `;
            salvageContainer.appendChild(row);
        });
    }
}

function selectEntityById(entityId) {
    const entity = [...usvs, ...uavs].find(e => e.id === entityId);
    if (entity) {
        selectedEntity = entity;
        camera.x = entity.position.x;
        camera.y = entity.position.y;
        updateControlPanel();
        updateEntitySelect();
        updateDataPanel();
    }
}

function updateStatusBar() {
    const usvCountEl = document.getElementById('usv-count');
    const uavCountEl = document.getElementById('uav-count');
    const zoomLevelEl = document.getElementById('zoom-level');
    const simTimeEl = document.getElementById('sim-time');
    
    if (usvCountEl) usvCountEl.textContent = usvs.length;
    if (uavCountEl) uavCountEl.textContent = uavs.filter(u => u.isFlying).length;
    if (zoomLevelEl) zoomLevelEl.textContent = camera.zoom.toFixed(2) + 'x';
    if (simTimeEl) {
        const minutes = Math.floor(simTime / 60);
        const seconds = Math.floor(simTime % 60);
        simTimeEl.textContent = 
            `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
}

function selectEntity() {
    const select = document.getElementById('entity-select');
    const id = select.value;
    if (!id) return;
    
    selectedEntity = usvs.find(u => u.id === id) || uavs.find(u => u.id === id);
    if (selectedEntity) {
        camera.x = selectedEntity.position.x;
        camera.y = selectedEntity.position.y;
        updateControlPanel();
    }
}

function updateSpeed() {
    if (!selectedEntity) return;
    const speed = parseFloat(document.getElementById('speed-slider').value);
    const maxSpeed = selectedEntity instanceof UAV ? CONFIG.uavMaxSpeed : CONFIG.usvMaxSpeed;
    selectedEntity.targetSpeed = Math.min(speed, maxSpeed);
    document.getElementById('speed-value').textContent = selectedEntity.targetSpeed.toFixed(1) + ' m/s';
}

function updateHeading() {
    if (!selectedEntity) return;
    const headingDeg = parseFloat(document.getElementById('heading-slider').value);
    selectedEntity.targetHeading = (90 - headingDeg) * Math.PI / 180;
    document.getElementById('heading-value').textContent = Math.round(headingDeg) + '°';
}

function updateAltitude() {
    if (!selectedEntity || !(selectedEntity instanceof UAV)) return;
    const altitude = parseFloat(document.getElementById('altitude-slider').value);
    selectedEntity.targetAltitude = altitude;
    document.getElementById('altitude-value').textContent = altitude + ' m';
}

function launchDrone() {
    if (!selectedEntity || !(selectedEntity instanceof UAV)) return;
    const uav = selectedEntity;
    if (uav.usvId) {
        const usv = usvs.find(u => u.id === uav.usvId);
        if (usv) {
            usv.droneCount--;
            uav.usvId = null;
        }
    }
    uav.isFlying = true;
    uav.targetSpeed = 40;
    uav.targetAltitude = 50;
    updateControlPanel();
    updateEntitySelect();
}

function landDrone() {
    if (!selectedEntity || !(selectedEntity instanceof UAV)) return;
    const uav = selectedEntity;
    let nearestUsv = null;
    let nearestDist = Infinity;
    usvs.forEach(usv => {
        if (usv.droneCount < usv.maxDrones) {
            const dist = Math.hypot(usv.position.x - uav.position.x, usv.position.y - uav.position.y);
            if (dist < nearestDist) {
                nearestDist = dist;
                nearestUsv = usv;
            }
        }
    });
    if (nearestUsv) {
        uav.isLanding = true;
        uav.landingUSV = nearestUsv.id;
        nearestUsv.droneCount++;
        updateControlPanel();
        updateEntitySelect();
    }
}

function deployDroneFromUSV() {
    if (!selectedEntity || !(selectedEntity instanceof USV)) return;
    const usv = selectedEntity;
    if (usv.droneCount > 0) {
        const uav = uavs.find(u => u.usvId === usv.id && !u.isFlying);
        if (uav) {
            usv.droneCount--;
            uav.usvId = null;
            uav.isFlying = true;
            uav.targetSpeed = 40;
            uav.targetAltitude = 50;
            selectedEntity = uav;
            updateEntitySelect();
            updateControlPanel();
        }
    }
}

function resetSimulation() {
    initSimulation();
}

window.onload = function() {
    initCanvas();
    initRendering();

    const configModal = document.getElementById('config-modal');
    const usvConfigListEl = document.getElementById('usv-config-list');

    if (configModal && usvConfigListEl) {
        initConfigModal();
    } else {
        initSimulation();
        initFog();
        initPanels();
        document.getElementById('main-header').style.display = 'flex';
        document.getElementById('status-bar').style.display = 'flex';
        lastTime = Date.now();
        animate();
    }
    
    setTimeout(() => {
        const loadingOverlay = document.getElementById('loading-overlay');
        if (loadingOverlay) {
            loadingOverlay.classList.add('hidden');
        }
    }, 500);
};

let usvConfigList = [];

function initConfigModal() {
    const usvList = document.getElementById('usv-config-list');
    if (!usvList) return;
    
    loadDefaultScenario();
}

function loadDefaultScenario() {
    const defaultPts = [
        { x: -500, y: 200 }, { x: 500, y: 200 },
        { x: 500, y: 1200 }, { x: -500, y: 1200 }
    ];
    for (let i = 0; i < 4; i++) {
        const xEl = document.getElementById(`config-bp-${i}-x`);
        const yEl = document.getElementById(`config-bp-${i}-y`);
        if (xEl) xEl.value = defaultPts[i].x;
        if (yEl) yEl.value = defaultPts[i].y;
    }
    const maxDronesEl = document.getElementById('config-max-drones');
    const simSpeedEl = document.getElementById('config-sim-speed');
    
    if (maxDronesEl) maxDronesEl.value = 2;
    if (simSpeedEl) simSpeedEl.value = 1;
    
    const usvList = document.getElementById('usv-config-list');
    if (!usvList) return;
    
    usvList.innerHTML = '';
    usvConfigList = [];
    clearRescueConfigList();
    clearSalvageConfigList();
    
    const defaultUSVs = [
        { id: 1, x: 0, y: 0, heading: 0, speed: 0, drones: 2 },
        { id: 2, x: 40, y: 0, heading: 0, speed: 0, drones: 2 },
        { id: 3, x: 80, y: 0, heading: 0, speed: 0, drones: 2 }
    ];
    
    defaultUSVs.forEach(usv => {
        addUSVConfig(usv);
    });
}

function addUSVConfig(existingConfig = null) {
    const usvList = document.getElementById('usv-config-list');
    const configIndex = usvConfigList.length;
    
    const config = existingConfig || {
        id: configIndex + 1,
        x: configIndex * 40,
        y: 0,
        heading: 0,
        speed: 0,
        drones: 2
    };
    
    usvConfigList.push(config);
    
    const configItem = document.createElement('div');
    configItem.className = 'usv-config-item';
    configItem.id = `usv-config-${configIndex}`;
    configItem.innerHTML = `
        <div class="usv-config-header">
            <h4>🚢 无人艇 #${configIndex + 1}</h4>
            <button onclick="removeUSVConfig(${configIndex})">🗑️ 删除</button>
        </div>
        <div class="usv-config-grid">
            <div class="usv-config-field">
                <label>ID编号</label>
                <input type="number" id="usv-id-${configIndex}" value="${config.id}" min="1">
            </div>
            <div class="usv-config-field">
                <label>X位置 (m)</label>
                <input type="number" id="usv-x-${configIndex}" value="${config.x.toFixed(1)}" step="1">
            </div>
            <div class="usv-config-field">
                <label>Y位置 (m)</label>
                <input type="number" id="usv-y-${configIndex}" value="${config.y.toFixed(1)}" step="1">
            </div>
            <div class="usv-config-field">
                <label>初始航向 (°)</label>
                <input type="number" id="usv-heading-${configIndex}" value="${config.heading.toFixed(0)}" min="0" max="360">
            </div>
            <div class="usv-config-field">
                <label>初始航速 (m/s)</label>
                <input type="number" id="usv-speed-${configIndex}" value="${config.speed.toFixed(1)}" min="0" max="15">
            </div>
            <div class="usv-config-field">
                <label>载机数量</label>
                <input type="number" id="usv-drones-${configIndex}" value="${config.drones}" min="0" max="5">
            </div>
        </div>
    `;
    
    usvList.appendChild(configItem);
}

function removeUSVConfig(index) {
    const configItem = document.getElementById(`usv-config-${index}`);
    if (configItem) {
        configItem.remove();
        usvConfigList[index] = null;
    }
}

let rescueConfigList = [];
let salvageConfigList = [];

function addRescueConfig(existingConfig = null) {
    const list = document.getElementById('rescue-config-list');
    const index = rescueConfigList.length;

    const config = existingConfig || { x: 0, y: 0, waitTime: 7200, label: '' };
    rescueConfigList.push(config);

    const item = document.createElement('div');
    item.className = 'usv-config-item';
    item.id = `rescue-item-${index}`;
    item.innerHTML = `
        <div class="usv-config-grid" style="grid-template-columns: repeat(2, 1fr); gap: 8px;">
            <div class="usv-config-field">
                <label>X坐标</label>
                <input type="number" id="rescue-x-${index}" value="${config.x}" style="width: 100%; box-sizing: border-box;">
            </div>
            <div class="usv-config-field">
                <label>Y坐标</label>
                <input type="number" id="rescue-y-${index}" value="${config.y}" style="width: 100%; box-sizing: border-box;">
            </div>
            <div class="usv-config-field">
                <label>等待时间(秒)</label>
                <input type="number" id="rescue-wait-${index}" value="${config.waitTime}" min="5" max="600" style="width: 100%; box-sizing: border-box;">
            </div>
            <div class="usv-config-field">
                <label>标签</label>
                <input type="text" id="rescue-label-${index}" value="${config.label}" placeholder="人员${index + 1}" style="width: 100%; box-sizing: border-box;">
            </div>
        </div>
        <button class="btn btn-danger" onclick="removeRescueConfig(${index})" style="margin-top: 8px; width: 100%; padding: 6px;">❌ 删除</button>
    `;
    list.appendChild(item);
}

function removeRescueConfig(index) {
    const item = document.getElementById(`rescue-item-${index}`);
    if (item) item.remove();
    rescueConfigList[index] = null;
}

function clearRescueConfigList() {
    document.getElementById('rescue-config-list').innerHTML = '';
    rescueConfigList = [];
}

function addSalvageConfig(existingConfig = null) {
    const list = document.getElementById('salvage-config-list');
    const index = salvageConfigList.length;

    const config = existingConfig || { x: 0, y: 0, label: '' };
    salvageConfigList.push(config);

    const item = document.createElement('div');
    item.className = 'usv-config-item';
    item.id = `salvage-item-${index}`;
    item.innerHTML = `
        <div class="usv-config-grid" style="grid-template-columns: repeat(2, 1fr); gap: 8px;">
            <div class="usv-config-field">
                <label>X坐标</label>
                <input type="number" id="salvage-x-${index}" value="${config.x}" style="width: 100%; box-sizing: border-box;">
            </div>
            <div class="usv-config-field">
                <label>Y坐标</label>
                <input type="number" id="salvage-y-${index}" value="${config.y}" style="width: 100%; box-sizing: border-box;">
            </div>
            <div class="usv-config-field" style="grid-column: span 2;">
                <label>标签</label>
                <input type="text" id="salvage-label-${index}" value="${config.label}" placeholder="物资${index + 1}" style="width: 100%; box-sizing: border-box;">
            </div>
        </div>
        <button class="btn btn-danger" onclick="removeSalvageConfig(${index})" style="margin-top: 8px; width: 100%; padding: 6px;">❌ 删除</button>
    `;
    list.appendChild(item);
}

function removeSalvageConfig(index) {
    const item = document.getElementById(`salvage-item-${index}`);
    if (item) item.remove();
    salvageConfigList[index] = null;
}

function clearSalvageConfigList() {
    document.getElementById('salvage-config-list').innerHTML = '';
    salvageConfigList = [];
}

function quickDeployUSVs() {
    const count = parseInt(document.getElementById('usv-quick-count').value) || 3;
    const usvList = document.getElementById('usv-config-list');
    usvList.innerHTML = '';
    usvConfigList = [];
    for (let i = 0; i < count; i++) {
        addUSVConfig({ id: i + 1, x: i * 40, y: 0, heading: 0, speed: 0, drones: 2 });
    }
}

function quickDeployRescue() {
    const count = parseInt(document.getElementById('rescue-quick-count').value) || 0;
    const waitTime = parseFloat(document.getElementById('rescue-default-wait').value) || 7200;
    
    const tempPts = [];
    for (let i = 0; i < 4; i++) {
        const xEl = document.getElementById(`config-bp-${i}-x`);
        const yEl = document.getElementById(`config-bp-${i}-y`);
        tempPts.push({
            x: xEl ? parseFloat(xEl.value) || 0 : boundaryPoints[i].x,
            y: yEl ? parseFloat(yEl.value) || 0 : boundaryPoints[i].y
        });
    }
    const savedPts = boundaryPoints;
    boundaryPoints = tempPts;

    clearRescueConfigList();
    for (let i = 0; i < count; i++) {
        const pt = getRandomPointInBoundary();
        addRescueConfig({ x: Math.round(pt.x), y: Math.round(pt.y), waitTime: waitTime, label: '人员' + (i + 1) });
    }
    boundaryPoints = savedPts;
}

function quickDeploySalvage() {
    const count = parseInt(document.getElementById('salvage-quick-count').value) || 0;
    
    const tempPts = [];
    for (let i = 0; i < 4; i++) {
        const xEl = document.getElementById(`config-bp-${i}-x`);
        const yEl = document.getElementById(`config-bp-${i}-y`);
        tempPts.push({
            x: xEl ? parseFloat(xEl.value) || 0 : boundaryPoints[i].x,
            y: yEl ? parseFloat(yEl.value) || 0 : boundaryPoints[i].y
        });
    }
    const savedPts = boundaryPoints;
    boundaryPoints = tempPts;

    clearSalvageConfigList();
    for (let i = 0; i < count; i++) {
        const pt = getRandomPointInBoundary();
        addSalvageConfig({ x: Math.round(pt.x), y: Math.round(pt.y), label: '物资' + (i + 1) });
    }
    boundaryPoints = savedPts;
}

function autoArrangeUSVs() {
    const count = usvConfigList.filter(c => c !== null).length || 3;
    
    const tempPts = [];
    for (let i = 0; i < 4; i++) {
        const xEl = document.getElementById(`config-bp-${i}-x`);
        const yEl = document.getElementById(`config-bp-${i}-y`);
        tempPts.push({
            x: xEl ? parseFloat(xEl.value) || 0 : boundaryPoints[i].x,
            y: yEl ? parseFloat(yEl.value) || 0 : boundaryPoints[i].y
        });
    }
    const savedPts = boundaryPoints;
    boundaryPoints = tempPts;
    const extent = getBoundaryMaxExtent();
    boundaryPoints = savedPts;
    
    const radius = Math.min(extent * 0.2, 200);
    
    usvConfigList.forEach((config, index) => {
        if (config !== null) {
            const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
            document.getElementById(`usv-x-${index}`).value = (Math.cos(angle) * radius).toFixed(1);
            document.getElementById(`usv-y-${index}`).value = (Math.sin(angle) * radius).toFixed(1);
            document.getElementById(`usv-heading-${index}`).value = ((90 - angle * 180 / Math.PI) + 360) % 360;
        }
    });
}

function loadFromJSON() {
    document.getElementById('load-json-input').click();
}

function handleJSONLoad(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const data = JSON.parse(e.target.result);
            applyLoadedConfig(data);
        } catch (error) {
            alert('加载配置文件失败：' + error.message);
        }
    };
    reader.readAsText(file);
}

function applyLoadedConfig(data) {
    if (data.global) {
        if (data.global.boundaryPoints && data.global.boundaryPoints.length === 4) {
            for (let i = 0; i < 4; i++) {
                const xEl = document.getElementById(`config-bp-${i}-x`);
                const yEl = document.getElementById(`config-bp-${i}-y`);
                if (xEl) xEl.value = data.global.boundaryPoints[i].x || 0;
                if (yEl) yEl.value = data.global.boundaryPoints[i].y || 0;
            }
        } else {
            const bx = data.global.boundsX || data.global.bounds || 500;
            const by = data.global.boundsY || data.global.bounds || 500;
            const defaultPts = [
                { x: -bx, y: -by }, { x: bx, y: -by },
                { x: bx, y: by }, { x: -bx, y: by }
            ];
            for (let i = 0; i < 4; i++) {
                const xEl = document.getElementById(`config-bp-${i}-x`);
                const yEl = document.getElementById(`config-bp-${i}-y`);
                if (xEl) xEl.value = defaultPts[i].x;
                if (yEl) yEl.value = defaultPts[i].y;
            }
        }
        document.getElementById('config-sim-speed').value = data.global.simSpeed || 1;
        document.getElementById('config-max-drones').value = data.global.maxDrones || 2;
    }
    
    const usvList = document.getElementById('usv-config-list');
    usvList.innerHTML = '';
    usvConfigList = [];
    
    if (data.usvs && Array.isArray(data.usvs)) {
        data.usvs.forEach(usv => {
            addUSVConfig({
                id: usv.id || 1,
                x: usv.x || 0,
                y: usv.y || 0,
                heading: usv.heading || 0,
                speed: usv.speed || 5,
                drones: usv.drones || 2
            });
        });
    }
}

function applyConfig() {
    const pts = [];
    for (let i = 0; i < 4; i++) {
        const xEl = document.getElementById(`config-bp-${i}-x`);
        const yEl = document.getElementById(`config-bp-${i}-y`);
        pts.push({
            x: xEl ? parseFloat(xEl.value) || 0 : 0,
            y: yEl ? parseFloat(yEl.value) || 0 : 0
        });
    }
    boundaryPoints = pts;
    
    const simSpeed = parseFloat(document.getElementById('config-sim-speed').value) || 1;
    const maxDrones = parseInt(document.getElementById('config-max-drones').value) || 2;
    
    const validConfigs = [];
    usvConfigList.forEach((config, index) => {
        if (config !== null) {
            const xEl = document.getElementById(`usv-x-${index}`);
            const yEl = document.getElementById(`usv-y-${index}`);
            const headingEl = document.getElementById(`usv-heading-${index}`);
            const speedEl = document.getElementById(`usv-speed-${index}`);
            const dronesEl = document.getElementById(`usv-drones-${index}`);
            
            let x = 0, y = 0, heading = 0, speed = 0, drones = 2;
            
            if (xEl) {
                x = parseFloat(xEl.value);
                if (isNaN(x)) x = 0;
            }
            if (yEl) {
                y = parseFloat(yEl.value);
                if (isNaN(y)) y = 0;
            }
            if (headingEl) {
                heading = parseFloat(headingEl.value);
                if (isNaN(heading)) heading = 0;
            }
            if (speedEl) {
                if (speedEl.value === '') {
                    speed = 0;
                } else {
                    speed = parseFloat(speedEl.value);
                    if (isNaN(speed)) speed = 0;
                }
            }
            if (dronesEl) {
                drones = parseInt(dronesEl.value);
                if (isNaN(drones)) drones = 2;
            }
            
            validConfigs.push({ x, y, heading, speed, drones });
        }
    });
    
    CONFIG.simulationSpeed = simSpeed;
    
    const rescueConfigs = [];
    rescueConfigList.forEach((config, index) => {
        if (config !== null) {
            const xEl = document.getElementById(`rescue-x-${index}`);
            const yEl = document.getElementById(`rescue-y-${index}`);
            const waitEl = document.getElementById(`rescue-wait-${index}`);
            const labelEl = document.getElementById(`rescue-label-${index}`);
            rescueConfigs.push({
                x: xEl ? parseFloat(xEl.value) || 0 : 0,
                y: yEl ? parseFloat(yEl.value) || 0 : 0,
                waitTime: waitEl ? parseFloat(waitEl.value) || 7200 : 7200,
                label: labelEl ? labelEl.value || '' : ''
            });
        }
    });

    const salvageConfigs = [];
    salvageConfigList.forEach((config, index) => {
        if (config !== null) {
            const xEl = document.getElementById(`salvage-x-${index}`);
            const yEl = document.getElementById(`salvage-y-${index}`);
            const labelEl = document.getElementById(`salvage-label-${index}`);
            salvageConfigs.push({
                x: xEl ? parseFloat(xEl.value) || 0 : 0,
                y: yEl ? parseFloat(yEl.value) || 0 : 0,
                label: labelEl ? labelEl.value || '' : ''
            });
        }
    });
    
    initSimulationWithConfig(validConfigs, maxDrones);
    
    SimulationAPI.clearRescueTargets();
    rescueConfigs.forEach(c => SimulationAPI.addRescueTarget(c.x, c.y, c.waitTime, c.label));
    
    SimulationAPI.clearSalvageItems();
    salvageConfigs.forEach(c => SimulationAPI.addSalvageItem(c.x, c.y, c.label));

    const rescueDistanceEl = document.getElementById('rescue-distance');
    const rescueTimeEl = document.getElementById('rescue-time');
    const salvageDistanceEl = document.getElementById('salvage-distance');
    const salvageTimeEl = document.getElementById('salvage-time');

    if (rescueDistanceEl) SimulationAPI.setRescueDistance(parseFloat(rescueDistanceEl.value) || 20);
    if (rescueTimeEl) SimulationAPI.setRescueTime(parseFloat(rescueTimeEl.value) || 10);
    if (salvageDistanceEl) SimulationAPI.setSalvageDistance(parseFloat(salvageDistanceEl.value) || 20);
    if (salvageTimeEl) SimulationAPI.setSalvageTime(parseFloat(salvageTimeEl.value) || 30);
    
    closeConfigModal();
    
    document.getElementById('main-header').style.display = 'flex';
    document.getElementById('status-bar').style.display = 'flex';
    initPanels();
    
    initFog();
    if (webGLReady && typeof fogRendererWebGL !== 'undefined') {
        const extent = getBoundaryMaxExtent();
        fogRendererWebGL.setBounds(Math.max(extent * 2.4, 600));
        fogRendererWebGL.setBoundaryPoints(boundaryPoints);
    }
    
    if (!window.simulationStarted) {
        window.simulationStarted = true;
        lastTime = Date.now();
        animate();
    }
}

function initSimulationWithConfig(usvConfigs, maxDronesPerUSV) {
    usvs.length = 0;
    uavs = [];
    
    if (!usvConfigs || !Array.isArray(usvConfigs)) return;
    
    usvConfigs.forEach((config, index) => {
        if (!config) return;
        
        const heading = config.heading || 0;
        const headingRad = (90 - heading) * Math.PI / 180;
        
        const x = (typeof config.x === 'number' && !isNaN(config.x)) ? config.x : 0;
        const y = (typeof config.y === 'number' && !isNaN(config.y)) ? config.y : 0;
        const speed = (typeof config.speed === 'number' && !isNaN(config.speed)) ? config.speed : 0;
        const drones = (typeof config.drones === 'number' && !isNaN(config.drones)) ? config.drones : 2;
        
        const usv = new USV(`USV-${index + 1}`, x, y, speed, headingRad);
        
        usv.droneCount = drones;
        usv.maxDrones = Math.min(drones, maxDronesPerUSV);
        usvs.push(usv);
        
        for (let i = 0; i < drones; i++) {
            const uav = new UAV(`UAV-${uavs.length + 1}`, usv.id);
            uav.position = { ...usv.position };
            uav.heading = usv.heading;
            uavs.push(uav);
        }
    });
    
    initFog();
    updateExploration();
    
    updateEntitySelect();
    setupDataPanelEvents();
    updateDataPanel();
    updateStatusBar();
    updateFogUI();
    if (usvs.length > 0) {
        selectedEntity = usvs[0];
        updateControlPanel();
    }
}

function exportScenario() {
    const pts = [];
    for (let i = 0; i < 4; i++) {
        const xEl = document.getElementById(`config-bp-${i}-x`);
        const yEl = document.getElementById(`config-bp-${i}-y`);
        pts.push({
            x: xEl ? parseFloat(xEl.value) || 0 : 0,
            y: yEl ? parseFloat(yEl.value) || 0 : 0
        });
    }
    const simSpeed = parseFloat(document.getElementById('config-sim-speed')?.value) || 1;
    const maxDrones = parseInt(document.getElementById('config-max-drones')?.value) || 2;
    
    const validConfigs = [];
    usvConfigList.forEach((config, index) => {
        if (config !== null) {
            const x = parseFloat(document.getElementById(`usv-x-${index}`).value) || 0;
            const y = parseFloat(document.getElementById(`usv-y-${index}`).value) || 0;
            const heading = parseFloat(document.getElementById(`usv-heading-${index}`).value) || 0;
            const speed = parseFloat(document.getElementById(`usv-speed-${index}`).value) || 5;
            const drones = parseInt(document.getElementById(`usv-drones-${index}`).value) || 2;
            
            validConfigs.push({ id: index + 1, x, y, heading, speed, drones });
        }
    });
    
    const scenario = {
        version: "1.0",
        timestamp: new Date().toISOString(),
        global: {
            boundaryPoints: pts,
            simSpeed: simSpeed,
            maxDrones: maxDrones
        },
        usvs: validConfigs
    };
    
    const blob = new Blob([JSON.stringify(scenario, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scenario_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
}

function importScenario(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const data = JSON.parse(e.target.result);
            applyLoadedConfig(data);
            document.getElementById('config-modal').classList.add('active');
        } catch (error) {
            alert('导入场景文件失败：' + error.message);
        }
    };
    reader.readAsText(file);
}

function closeConfigModal() {
    document.getElementById('config-modal').classList.remove('active');
}

function openConfigModal() {
    document.getElementById('config-modal').classList.add('active');
}



function toggleGuideDisplay() {
    SimulationAPI.toggleGuideDisplay();
}

function clearAllGuides() {
    SimulationAPI.clearAllGuides();
    updateGuideList();
}

function addGuidePoint() {
    const x = parseFloat(document.getElementById('guide-point-x').value) || 0;
    const y = parseFloat(document.getElementById('guide-point-y').value) || 0;
    const label = document.getElementById('guide-point-label').value || '目标';
    
    SimulationAPI.addGuidePoint(x, y, 6, 'rgba(255, 165, 0, 0.9)', label);
    updateGuideList();
    
    document.getElementById('guide-point-x').value = '';
    document.getElementById('guide-point-y').value = '';
    document.getElementById('guide-point-label').value = '';
}

function addGuideLine() {
    const x1 = parseFloat(document.getElementById('guide-line-x1').value) || -100;
    const y1 = parseFloat(document.getElementById('guide-line-y1').value) || 0;
    const x2 = parseFloat(document.getElementById('guide-line-x2').value) || 100;
    const y2 = parseFloat(document.getElementById('guide-line-y2').value) || 0;
    const color = document.getElementById('guide-line-color').value || 'rgba(255, 0, 0, 0.8)';
    const width = parseFloat(document.getElementById('guide-line-width').value) || 2;
    const label = document.getElementById('guide-line-label').value || '路径';
    
    SimulationAPI.addGuideLine(x1, y1, x2, y2, color, width, label);
    updateGuideList();
    
    document.getElementById('guide-line-x1').value = '';
    document.getElementById('guide-line-y1').value = '';
    document.getElementById('guide-line-x2').value = '';
    document.getElementById('guide-line-y2').value = '';
}

function addGuideBox() {
    const x = parseFloat(document.getElementById('guide-box-x').value) || 0;
    const y = parseFloat(document.getElementById('guide-box-y').value) || 0;
    const w = parseFloat(document.getElementById('guide-box-w').value) || 100;
    const h = parseFloat(document.getElementById('guide-box-h').value) || 100;
    const color = document.getElementById('guide-box-color').value || 'rgba(0, 255, 0, 0.6)';
    const fill = document.getElementById('guide-box-fill').value === 'true';
    const label = document.getElementById('guide-box-label').value || '安全区';
    
    SimulationAPI.addGuideBox(x, y, w, h, color, fill, label);
    updateGuideList();
    
    document.getElementById('guide-box-x').value = '';
    document.getElementById('guide-box-y').value = '';
    document.getElementById('guide-box-w').value = '';
    document.getElementById('guide-box-h').value = '';
}

function removeGuideElement(type, id) {
    SimulationAPI.removeGuideElement(type, id);
    updateGuideList();
}

function updateGuideList() {
    const list = document.getElementById('guide-list');
    const countEl = document.getElementById('guide-count');
    const guideData = SimulationAPI.getGuideElements();
    const totalCount = guideData.data.points.length + guideData.data.lines.length + guideData.data.boxes.length;
    
    if (countEl) countEl.textContent = totalCount;
    
    if (totalCount === 0) {
        list.innerHTML = '<div style="color: rgba(255,255,255,0.5); text-align: center; padding: 15px; font-size: 13px;">暂无辅助元素</div>';
        return;
    }
    
    let html = '';
    
    guideData.data.points.forEach(point => {
        html += `<div style="padding: 6px 8px; margin-bottom: 4px; background: rgba(255,255,255,0.05); border-radius: 6px; display: flex; justify-content: space-between; align-items: center; font-size: 12px;">
            <span>📍 ${point.label} (${point.x.toFixed(0)}, ${point.y.toFixed(0)})</span>
            <button onclick="removeGuideElement('point', '${point.id}')" style="background: rgba(239, 68, 68, 0.6); color: white; border: none; padding: 3px 8px; border-radius: 4px; cursor: pointer; font-size: 11px;">✕</button>
        </div>`;
    });
    
    guideData.data.lines.forEach(line => {
        html += `<div style="padding: 6px 8px; margin-bottom: 4px; background: rgba(255,255,255,0.05); border-radius: 6px; display: flex; justify-content: space-between; align-items: center; font-size: 12px;">
            <span>📏 ${line.label}</span>
            <button onclick="removeGuideElement('line', '${line.id}')" style="background: rgba(239, 68, 68, 0.6); color: white; border: none; padding: 3px 8px; border-radius: 4px; cursor: pointer; font-size: 11px;">✕</button>
        </div>`;
    });
    
    guideData.data.boxes.forEach(box => {
        html += `<div style="padding: 6px 8px; margin-bottom: 4px; background: rgba(255,255,255,0.05); border-radius: 6px; display: flex; justify-content: space-between; align-items: center; font-size: 12px;">
            <span>🟦 ${box.label}</span>
            <button onclick="removeGuideElement('box', '${box.id}')" style="background: rgba(239, 68, 68, 0.6); color: white; border: none; padding: 3px 8px; border-radius: 4px; cursor: pointer; font-size: 11px;">✕</button>
        </div>`;
    });
    
    list.innerHTML = html;
}

function setDrawMode(mode) {
    drawMode = mode;
    drawStartPoint = null;
    tempGuideElement = null;
    
    document.getElementById('btn-draw-point').className = 'btn ' + (mode === 'point' ? 'btn-warning' : 'btn-primary');
    document.getElementById('btn-draw-line').className = 'btn ' + (mode === 'line' ? 'btn-warning' : 'btn-primary');
    document.getElementById('btn-draw-box').className = 'btn ' + (mode === 'box' ? 'btn-warning' : 'btn-primary');
    
    const status = document.getElementById('draw-status');
    const cancelBtn = document.getElementById('btn-cancel-draw');
    
    if (mode === 'point') {
        status.textContent = '点击场景添加点';
        cancelBtn.style.display = 'block';
    } else if (mode === 'line') {
        status.textContent = '点击设置起点，再次点击设置终点';
        cancelBtn.style.display = 'block';
    } else if (mode === 'box') {
        status.textContent = '点击设置左上角，再次点击设置右下角';
        cancelBtn.style.display = 'block';
    }
}

function cancelDraw() {
    drawMode = null;
    drawStartPoint = null;
    tempGuideElement = null;
    
    document.getElementById('btn-draw-point').className = 'btn btn-primary';
    document.getElementById('btn-draw-line').className = 'btn btn-primary';
    document.getElementById('btn-draw-box').className = 'btn btn-primary';
    document.getElementById('draw-status').textContent = '选择绘制模式';
    document.getElementById('btn-cancel-draw').style.display = 'none';
}

function handleCanvasClick(e) {
    if (!drawMode) return;
    
    const rect = canvas.getBoundingClientRect();
    const mouseX = (e.clientX - rect.left) / camera.zoom + camera.x - canvas.width / (2 * camera.zoom);
    const mouseY = -(e.clientY - rect.top) / camera.zoom + camera.y + canvas.height / (2 * camera.zoom);
    
    if (drawMode === 'point') {
        const label = '点' + (guidePoints.length + 1);
        SimulationAPI.addGuidePoint(mouseX, mouseY, 6, 'rgba(255, 165, 0, 0.9)', label);
        updateGuideList();
    } else if (drawMode === 'line') {
        if (!drawStartPoint) {
            drawStartPoint = { x: mouseX, y: mouseY };
            const label = '线' + (guideLines.length + 1);
            tempGuideElement = SimulationAPI.addGuideLine(mouseX, mouseY, mouseX, mouseY, 'rgba(0, 255, 255, 0.8)', 2, label);
            document.getElementById('draw-status').textContent = `起点: (${mouseX.toFixed(0)}, ${mouseY.toFixed(0)}) - 点击设置终点`;
        } else {
            const line = guideLines.find(l => l.id === tempGuideElement.id);
            if (line) {
                line.x2 = mouseX;
                line.y2 = mouseY;
                line.color = 'rgba(0, 255, 255, 0.8)';
            }
            drawStartPoint = null;
            tempGuideElement = null;
            setDrawMode('line');
            updateGuideList();
        }
    } else if (drawMode === 'box') {
        if (!drawStartPoint) {
            drawStartPoint = { x: mouseX, y: mouseY };
            const label = '框' + (guideBoxes.length + 1);
            tempGuideElement = SimulationAPI.addGuideBox(mouseX, mouseY, 0, 0, 'rgba(0, 255, 0, 0.6)', false, label);
            document.getElementById('draw-status').textContent = `起点: (${mouseX.toFixed(0)}, ${mouseY.toFixed(0)}) - 点击设置右下角`;
        } else {
            const box = guideBoxes.find(b => b.id === tempGuideElement.id);
            if (box) {
                box.width = mouseX - drawStartPoint.x;
                box.height = mouseY - drawStartPoint.y;
                if (box.width < 0) {
                    box.x = mouseX;
                    box.width = Math.abs(box.width);
                }
                if (box.height < 0) {
                    box.y = mouseY;
                    box.height = Math.abs(box.height);
                }
                box.color = 'rgba(0, 255, 0, 0.6)';
            }
            drawStartPoint = null;
            tempGuideElement = null;
            setDrawMode('box');
            updateGuideList();
        }
    }
}

function drawTempElements() {
    if (tempGuideElement && drawStartPoint) {
        ctx.save();
        ctx.globalAlpha = 0.6;
        
        if (tempGuideElement.id.includes('guide_line')) {
            const line = guideLines.find(l => l.id === tempGuideElement.id);
            if (line) {
                ctx.strokeStyle = 'rgba(0, 255, 255, 0.8)';
                ctx.lineWidth = 3 / camera.zoom;
                ctx.setLineDash([5 / camera.zoom, 5 / camera.zoom]);
                ctx.beginPath();
                ctx.moveTo(line.x1, line.y1);
                ctx.lineTo(line.x2, line.y2);
                ctx.stroke();
                ctx.setLineDash([]);
                
                ctx.fillStyle = 'rgba(0, 255, 255, 0.5)';
                ctx.beginPath();
                ctx.arc(line.x1, line.y1, 5 / camera.zoom, 0, Math.PI * 2);
                ctx.fill();
                ctx.beginPath();
                ctx.arc(line.x2, line.y2, 5 / camera.zoom, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (tempGuideElement.id.includes('guide_box')) {
            const box = guideBoxes.find(b => b.id === tempGuideElement.id);
            if (box) {
                ctx.strokeStyle = 'rgba(0, 255, 0, 0.8)';
                ctx.lineWidth = 2 / camera.zoom;
                ctx.setLineDash([5 / camera.zoom, 5 / camera.zoom]);
                ctx.strokeRect(box.x, box.y, box.width, box.height);
                ctx.setLineDash([]);
                
                ctx.fillStyle = 'rgba(0, 255, 0, 0.3)';
                ctx.fillRect(box.x, box.y, box.width, box.height);
            }
        }
        
        ctx.restore();
    }
}

// 面板折叠/展开功能
let panelStates = {
    'control-panel': { collapsed: true },
    'guide-panel': { collapsed: true },
    'fog-panel': { collapsed: true },
    'data-panel': { collapsed: false }
};

const leftPanels = ['control-panel', 'guide-panel', 'fog-panel'];

function openPanel(panelId) {
    leftPanels.forEach(id => {
        const p = document.getElementById(id);
        if (id === panelId) {
            p.style.display = 'block';
            panelStates[id].collapsed = false;
        } else {
            p.style.display = 'none';
            panelStates[id].collapsed = true;
        }
    });
}

function closePanel(panelId) {
    document.getElementById(panelId).style.display = 'none';
    panelStates[panelId].collapsed = true;
}

function togglePanel(panelId) {
    const panel = document.getElementById(panelId);
    const state = panelStates[panelId];

    if (panelId === 'data-panel') {
        state.collapsed = !state.collapsed;
        const tab = document.getElementById('data-panel-tab');
        if (state.collapsed) {
            panel.style.display = 'none';
            tab.style.display = 'flex';
        } else {
            panel.style.display = 'block';
            tab.style.display = 'none';
        }
    } else {
        if (state.collapsed) {
            openPanel(panelId);
        } else {
            closePanel(panelId);
        }
    }
}

function initPanels() {
    leftPanels.forEach(id => {
        document.getElementById(id).style.display = 'none';
        panelStates[id].collapsed = true;
    });
    document.getElementById('left-sidebar').style.display = 'flex';
    document.getElementById('data-panel').style.display = 'block';
    document.getElementById('data-panel-tab').style.display = 'none';
    panelStates['data-panel'].collapsed = false;
}

// ==================== 迷雾系统 ====================

let fogUpdateThrottle = 0;
const FOG_UPDATE_INTERVAL = 16;
let webGLReady = false;
let exploredCircles = [];

function isPointExplored(wx, wy) {
    if (!CONFIG.fog.enabled) return true;
    for (let i = 0; i < exploredCircles.length; i++) {
        const c = exploredCircles[i];
        if (Math.hypot(wx - c.x, wy - c.y) <= c.r) return true;
    }
    return false;
}

function drawFog() {
    if (!CONFIG.fog.enabled) return;
    if (!webGLReady || typeof fogRendererWebGL === 'undefined') return;
    fogRendererWebGL.render(camera.x, camera.y, camera.zoom);
}

function initFog() {
    fogUpdateThrottle = 0;
    exploredCircles = [];
    if (webGLReady && typeof fogRendererWebGL !== 'undefined') {
        fogRendererWebGL.clearFog();
    }
}

function updateExploration() {
    if (!CONFIG.fog.enabled) return;

    const now = performance.now();
    if (now - fogUpdateThrottle < FOG_UPDATE_INTERVAL) return;
    fogUpdateThrottle = now;

    if (!webGLReady || typeof fogRendererWebGL === 'undefined') return;

    usvs.forEach(usv => {
        fogRendererWebGL.explorePoint(usv.position.x, usv.position.y, CONFIG.fog.usvDetectionRadius);
        exploredCircles.push({ x: usv.position.x, y: usv.position.y, r: CONFIG.fog.usvDetectionRadius });
    });

    uavs.forEach(uav => {
        if (uav.isFlying) {
            fogRendererWebGL.explorePoint(uav.position.x, uav.position.y, CONFIG.fog.uavDetectionRadius);
            exploredCircles.push({ x: uav.position.x, y: uav.position.y, r: CONFIG.fog.uavDetectionRadius });
        }
    });

    if (exploredCircles.length > 2500000000) {
        exploredCircles = exploredCircles.slice(-2000000000);
    }
}

// 更新迷雾 UI 显示
function updateFogUI() {
    const toggleBtn = document.getElementById('fog-toggle');
    const usvRadiusSlider = document.getElementById('fog-usv-radius');
    const uavRadiusSlider = document.getElementById('fog-uav-radius');
    const usvRadiusValue = document.getElementById('fog-usv-radius-value');
    const uavRadiusValue = document.getElementById('fog-uav-radius-value');
    
    if (toggleBtn) {
        toggleBtn.textContent = CONFIG.fog.enabled ? '👁️ 关闭迷雾' : '🌫️ 开启迷雾';
    }
    if (usvRadiusSlider) {
        usvRadiusSlider.value = CONFIG.fog.usvDetectionRadius;
    }
    if (usvRadiusValue) {
        usvRadiusValue.textContent = CONFIG.fog.usvDetectionRadius;
    }
    if (uavRadiusSlider) {
        uavRadiusSlider.value = CONFIG.fog.uavDetectionRadius;
    }
    if (uavRadiusValue) {
        uavRadiusValue.textContent = CONFIG.fog.uavDetectionRadius;
    }
}

// 设置无人艇探测半径
function setUSVDetectionRadius(radius) {
    CONFIG.fog.usvDetectionRadius = radius;
    updateFogUI();
}

// 设置无人机探测半径
function setUAVDetectionRadius(radius) {
    CONFIG.fog.uavDetectionRadius = radius;
    updateFogUI();
}

// 切换迷雾显示
function toggleFog() {
    CONFIG.fog.enabled = !CONFIG.fog.enabled;
    updateFogUI();
    
    const fogCanvasWebGL = document.getElementById('fog-canvas-webgl');
    fogCanvasWebGL.style.display = CONFIG.fog.enabled ? 'block' : 'none';
}

// 设置迷雾质量
function setFogQuality(quality) {
    const qualityValue = document.getElementById('fog-quality-value');
    if (qualityValue) {
        qualityValue.textContent = quality;
    }
    if (webGLReady && typeof fogRendererWebGL !== 'undefined') {
        const softness = Math.max(0.5, 11 - quality * 0.2);
        fogRendererWebGL.setEdgeSoftness(softness);
    }
}

// 重置迷雾
function resetFog() {
    initFog();
}

function calculateExplorationPercentage() {
    if (!CONFIG.fog.enabled) return 100;
    if (typeof fogRendererWebGL !== 'undefined' && fogRendererWebGL) {
        return fogRendererWebGL.getExplorationPercentage();
    }
    return 0;
}

function startAllRescueTimers() {
    rescueTargets.forEach(target => {
        if (target.status === 'waiting') {
            target.timerStarted = true;
            target.timerStartTime = simTime;
            target.status = 'timing';
        }
    });
}

// 渲染模式切换
function initRendering() {
    const fogCanvasWebGL = document.getElementById('fog-canvas-webgl');
    if (!fogCanvasWebGL || typeof fogRendererWebGL === 'undefined') {
        console.error('WebGL迷雾渲染器初始化失败');
        return;
    }

    try {
        if (fogRendererWebGL.init(fogCanvasWebGL)) {
            webGLReady = true;
            fogRendererWebGL.setBounds(Math.max(getBoundaryMaxExtent() * 2.4, 600));
            fogRendererWebGL.setBoundaryPoints(boundaryPoints);
            if (CONFIG.fog.enabled) {
                fogCanvasWebGL.style.display = 'block';
            }
        } else {
            console.error('WebGL不可用');
        }
    } catch (e) {
        console.error('WebGL初始化错误:', e);
    }
}

let lastStatsData = null;

function endSimulationAndShowStats() {
    const stats = SimulationAPI.endSimulation();
    lastStatsData = stats;
    showStatsModal(stats);
}

function showStatsModal(stats) {
    const content = document.getElementById('stats-content');
    if (!content) return;

    let html = '';

    html += `<div style="background: rgba(56,189,248,0.1); border-radius: 12px; padding: 16px; margin-bottom: 16px; border: 1px solid rgba(56,189,248,0.2);">
        <div style="font-size: 14px; color: #38bdf8; font-weight: 700; margin-bottom: 12px;">⏱️ 仿真概览</div>
        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px;">
            <div style="background: rgba(255,255,255,0.05); border-radius: 8px; padding: 10px;">
                <div style="font-size: 11px; color: #94a3b8;">仿真时长</div>
                <div style="font-size: 18px; color: #ffffff; font-weight: 700;">${stats.simTimeFormatted}</div>
            </div>
            <div style="background: rgba(255,255,255,0.05); border-radius: 8px; padding: 10px;">
                <div style="font-size: 11px; color: #94a3b8;">区域探测率</div>
                <div style="font-size: 18px; color: #22c55e; font-weight: 700;">${stats.explorationPercent}%</div>
            </div>
            <div style="background: rgba(255,255,255,0.05); border-radius: 8px; padding: 10px;">
                <div style="font-size: 11px; color: #94a3b8;">无人艇总航程</div>
                <div style="font-size: 18px; color: #fbbf24; font-weight: 700;">${stats.totalDistance}m</div>
            </div>
            <div style="background: rgba(255,255,255,0.05); border-radius: 8px; padding: 10px;">
                <div style="font-size: 11px; color: #94a3b8;">无人机总航程</div>
                <div style="font-size: 18px; color: #a78bfa; font-weight: 700;">${stats.totalUAVDistance}m</div>
            </div>
            <div style="background: rgba(255,255,255,0.05); border-radius: 8px; padding: 10px;">
                <div style="font-size: 11px; color: #94a3b8;">总救援耗时</div>
                <div style="font-size: 18px; color: #f59e0b; font-weight: 700;">${stats.totalRescueTime}s</div>
            </div>
            <div style="background: rgba(255,255,255,0.05); border-radius: 8px; padding: 10px;">
                <div style="font-size: 11px; color: #94a3b8;">飞行中无人机</div>
                <div style="font-size: 18px; color: #a78bfa; font-weight: 700;">${stats.flyingUAVCount}</div>
            </div>
        </div>
    </div>`;

    html += `<div style="background: rgba(239,68,68,0.1); border-radius: 12px; padding: 16px; margin-bottom: 16px; border: 1px solid rgba(239,68,68,0.2);">
        <div style="font-size: 14px; color: #ef4444; font-weight: 700; margin-bottom: 12px;">🆘 救援统计</div>
        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 8px;">
            <div style="background: rgba(255,255,255,0.05); border-radius: 8px; padding: 10px; text-align: center;">
                <div style="font-size: 11px; color: #94a3b8;">待救援</div>
                <div style="font-size: 20px; color: #f87171; font-weight: 700;">${stats.rescue.waiting + stats.rescue.timing}</div>
            </div>
            <div style="background: rgba(255,255,255,0.05); border-radius: 8px; padding: 10px; text-align: center;">
                <div style="font-size: 11px; color: #94a3b8;">救援成功</div>
                <div style="font-size: 20px; color: #22c55e; font-weight: 700;">${stats.rescue.rescued}</div>
            </div>
            <div style="background: rgba(255,255,255,0.05); border-radius: 8px; padding: 10px; text-align: center;">
                <div style="font-size: 11px; color: #94a3b8;">救援超时</div>
                <div style="font-size: 20px; color: #94a3b8; font-weight: 700;">${stats.rescue.expired}</div>
            </div>
        </div>
        <div style="background: rgba(255,255,255,0.05); border-radius: 8px; padding: 10px; text-align: center; margin-bottom: 12px;">
            <div style="font-size: 11px; color: #94a3b8;">救援成功率</div>
            <div style="font-size: 20px; color: ${stats.rescue.rescueRate >= 50 ? '#22c55e' : '#ef4444'}; font-weight: 700;">${stats.rescue.rescueRate}% (${stats.rescue.rescued}/${stats.rescue.total})</div>
        </div>`;

    if (stats.rescue.targets.length > 0) {
        html += `<div style="overflow-x: auto;">
            <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
                <thead>
                    <tr style="border-bottom: 1px solid rgba(255,255,255,0.2);">
                        <th style="padding: 6px 8px; text-align: left; color: #94a3b8; font-weight: 600;">标签</th>
                        <th style="padding: 6px 8px; text-align: center; color: #94a3b8; font-weight: 600;">状态</th>
                        <th style="padding: 6px 8px; text-align: center; color: #94a3b8; font-weight: 600;">发现时间</th>
                        <th style="padding: 6px 8px; text-align: center; color: #94a3b8; font-weight: 600;">等待时间</th>
                        <th style="padding: 6px 8px; text-align: center; color: #94a3b8; font-weight: 600;">救援耗时</th>
                        <th style="padding: 6px 8px; text-align: center; color: #94a3b8; font-weight: 600;">救援平台</th>
                    </tr>
                </thead>
                <tbody>`;
        stats.rescue.targets.forEach(t => {
            const statusMap = { rescued: '✅ 已救起', expired: '❌ 超时', timing: '🔴 计时中', waiting: '⏳ 等待中' };
            const statusText = statusMap[t.status] || t.status;
            const discTime = t.discoveredTime !== null ? t.discoveredTime + 's' : '-';
            const waitTime = t.waitTime > 0 ? t.waitTime + 's' : '-';
            const rescueTime = t.rescueTime > 0 ? t.rescueTime + 's' : '-';
            const rescuedBy = t.rescuedBy || '-';
            html += `<tr style="border-bottom: 1px solid rgba(255,255,255,0.05);">
                <td style="padding: 5px 8px; color: #e2e8f0;">${t.label}</td>
                <td style="padding: 5px 8px; text-align: center; color: #e2e8f0;">${statusText}</td>
                <td style="padding: 5px 8px; text-align: center; color: #93c5fd;">${discTime}</td>
                <td style="padding: 5px 8px; text-align: center; color: #fbbf24;">${waitTime}</td>
                <td style="padding: 5px 8px; text-align: center; color: #4ade80;">${rescueTime}</td>
                <td style="padding: 5px 8px; text-align: center; color: #c4b5fd;">${rescuedBy}</td>
            </tr>`;
        });
        html += `</tbody></table></div>`;
    }

    html += `</div>`;

    html += `<div style="background: rgba(34,197,94,0.1); border-radius: 12px; padding: 16px; margin-bottom: 16px; border: 1px solid rgba(34,197,94,0.2);">
        <div style="font-size: 14px; color: #22c55e; font-weight: 700; margin-bottom: 12px;">📦 打捞统计</div>
        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px;">
            <div style="background: rgba(255,255,255,0.05); border-radius: 8px; padding: 10px; text-align: center;">
                <div style="font-size: 11px; color: #94a3b8;">待打捞</div>
                <div style="font-size: 20px; color: #fbbf24; font-weight: 700;">${stats.salvage.available}</div>
            </div>
            <div style="background: rgba(255,255,255,0.05); border-radius: 8px; padding: 10px; text-align: center;">
                <div style="font-size: 11px; color: #94a3b8;">已打捞</div>
                <div style="font-size: 20px; color: #22c55e; font-weight: 700;">${stats.salvage.salvaged}</div>
            </div>
            <div style="background: rgba(255,255,255,0.05); border-radius: 8px; padding: 10px; text-align: center;">
                <div style="font-size: 11px; color: #94a3b8;">打捞率</div>
                <div style="font-size: 20px; color: #3b82f6; font-weight: 700;">${stats.salvage.salvageRate}%</div>
            </div>
        </div>`;

    if (stats.salvage.items && stats.salvage.items.length > 0) {
        html += `<div style="overflow-x: auto;">
            <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
                <thead>
                    <tr style="border-bottom: 1px solid rgba(255,255,255,0.2);">
                        <th style="padding: 6px 8px; text-align: left; color: #94a3b8; font-weight: 600;">标签</th>
                        <th style="padding: 6px 8px; text-align: center; color: #94a3b8; font-weight: 600;">状态</th>
                        <th style="padding: 6px 8px; text-align: center; color: #94a3b8; font-weight: 600;">发现时间</th>
                        <th style="padding: 6px 8px; text-align: center; color: #94a3b8; font-weight: 600;">等待时间</th>
                        <th style="padding: 6px 8px; text-align: center; color: #94a3b8; font-weight: 600;">打捞耗时</th>
                        <th style="padding: 6px 8px; text-align: center; color: #94a3b8; font-weight: 600;">打捞平台</th>
                    </tr>
                </thead>
                <tbody>`;
        stats.salvage.items.forEach(t => {
            const statusMap = { salvaged: '✅ 已打捞', available: '⏳ 待打捞' };
            const statusText = statusMap[t.status] || t.status;
            const discTime = t.discoveredTime !== null ? t.discoveredTime + 's' : '-';
            const waitTime = t.salvageWaitTime > 0 ? t.salvageWaitTime + 's' : '-';
            const salvageTime = t.salvageTime > 0 ? t.salvageTime + 's' : '-';
            const salvagedBy = t.salvagedBy || '-';
            html += `<tr style="border-bottom: 1px solid rgba(255,255,255,0.05);">
                <td style="padding: 5px 8px; color: #e2e8f0;">${t.label}</td>
                <td style="padding: 5px 8px; text-align: center; color: #e2e8f0;">${statusText}</td>
                <td style="padding: 5px 8px; text-align: center; color: #93c5fd;">${discTime}</td>
                <td style="padding: 5px 8px; text-align: center; color: #fbbf24;">${waitTime}</td>
                <td style="padding: 5px 8px; text-align: center; color: #4ade80;">${salvageTime}</td>
                <td style="padding: 5px 8px; text-align: center; color: #c4b5fd;">${salvagedBy}</td>
            </tr>`;
        });
        html += `</tbody></table></div>`;
    }

    html += `</div>`;

    html += `<div style="background: rgba(251,191,36,0.1); border-radius: 12px; padding: 16px; margin-bottom: 16px; border: 1px solid rgba(251,191,36,0.2);">
        <div style="font-size: 14px; color: #fbbf24; font-weight: 700; margin-bottom: 12px;">🚢 无人艇统计</div>`;

    stats.usvStats.forEach(usv => {
        html += `<div style="background: rgba(255,255,255,0.05); border-radius: 10px; padding: 12px; margin-bottom: 8px;">
            <div style="font-size: 13px; color: #fbbf24; font-weight: 700; margin-bottom: 8px;">${usv.id}</div>
            <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 6px;">
                <div style="text-align: center;">
                    <div style="font-size: 10px; color: #94a3b8;">航程</div>
                    <div style="font-size: 14px; color: #ffffff; font-weight: 600;">${usv.totalDistance}m</div>
                </div>
                <div style="text-align: center;">
                    <div style="font-size: 10px; color: #94a3b8;">平均速度</div>
                    <div style="font-size: 14px; color: #ffffff; font-weight: 600;">${usv.avgSpeed}m/s</div>
                </div>
                <div style="text-align: center;">
                    <div style="font-size: 10px; color: #94a3b8;">救援数</div>
                    <div style="font-size: 14px; color: #22c55e; font-weight: 600;">${usv.rescueCount}</div>
                </div>
                <div style="text-align: center;">
                    <div style="font-size: 10px; color: #94a3b8;">打捞数</div>
                    <div style="font-size: 14px; color: #3b82f6; font-weight: 600;">${usv.salvageCount}</div>
                </div>
            </div>
            <div style="display: flex; gap: 6px;">
                <div style="text-align: center; flex: 1;">
                    <div style="font-size: 10px; color: #94a3b8;">救援耗时</div>
                    <div style="font-size: 14px; color: #f59e0b; font-weight: 600;">${usv.rescueTime}s</div>
                </div>
            </div>`;

        if (usv.rescuedTargets.length > 0) {
            html += `<div style="margin-top: 8px; overflow-x: auto;">
                <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
                    <thead>
                        <tr style="border-bottom: 1px solid rgba(255,255,255,0.15);">
                            <th style="padding: 4px 6px; text-align: left; color: #94a3b8; font-weight: 600;">救援目标</th>
                            <th style="padding: 4px 6px; text-align: center; color: #94a3b8; font-weight: 600;">等待时间</th>
                            <th style="padding: 4px 6px; text-align: center; color: #94a3b8; font-weight: 600;">救援耗时</th>
                        </tr>
                    </thead>
                    <tbody>`;
            usv.rescuedTargets.forEach(t => {
                html += `<tr style="border-bottom: 1px solid rgba(255,255,255,0.05);">
                    <td style="padding: 3px 6px; color: #e2e8f0;">✅ ${t.label}</td>
                    <td style="padding: 3px 6px; text-align: center; color: #fbbf24;">${t.waitTime}s</td>
                    <td style="padding: 3px 6px; text-align: center; color: #4ade80;">${t.time}s</td>
                </tr>`;
            });
            html += `</tbody></table></div>`;
        }

        if (usv.salvagedItems.length > 0) {
            html += `<div style="margin-top: 6px; overflow-x: auto;">
                <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
                    <thead>
                        <tr style="border-bottom: 1px solid rgba(255,255,255,0.15);">
                            <th style="padding: 4px 6px; text-align: left; color: #94a3b8; font-weight: 600;">打捞物资</th>
                            <th style="padding: 4px 6px; text-align: center; color: #94a3b8; font-weight: 600;">等待时间</th>
                            <th style="padding: 4px 6px; text-align: center; color: #94a3b8; font-weight: 600;">打捞耗时</th>
                        </tr>
                    </thead>
                    <tbody>`;
            usv.salvagedItems.forEach(t => {
                html += `<tr style="border-bottom: 1px solid rgba(255,255,255,0.05);">
                    <td style="padding: 3px 6px; color: #e2e8f0;">✅ ${t.label}</td>
                    <td style="padding: 3px 6px; text-align: center; color: #fbbf24;">${t.waitTime}s</td>
                    <td style="padding: 3px 6px; text-align: center; color: #4ade80;">${t.time}s</td>
                </tr>`;
            });
            html += `</tbody></table></div>`;
        }

        html += `</div>`;
    });

    html += `</div>`;

    const flyingUAVs = stats.uavStats.filter(u => u.totalDistance > 0);
    if (flyingUAVs.length > 0) {
        html += `<div style="background: rgba(167,139,250,0.1); border-radius: 12px; padding: 16px; margin-bottom: 16px; border: 1px solid rgba(167,139,250,0.2);">
            <div style="font-size: 14px; color: #a78bfa; font-weight: 700; margin-bottom: 12px;">🚁 无人机统计</div>`;
        flyingUAVs.forEach(uav => {
            html += `<div style="background: rgba(255,255,255,0.05); border-radius: 8px; padding: 10px; margin-bottom: 6px; display: flex; justify-content: space-between; align-items: center;">
                <span style="font-size: 12px; color: #a78bfa; font-weight: 600;">${uav.id}</span>
                <div style="display: flex; gap: 16px;">
                    <span style="font-size: 11px; color: #d1d5db;">航程: ${uav.totalDistance}m</span>
                    <span style="font-size: 11px; color: #d1d5db;">均速: ${uav.avgSpeed}m/s</span>
                    <span style="font-size: 11px; color: ${uav.isFlying ? '#22c55e' : '#94a3b8'};">${uav.isFlying ? '飞行中' : '已着陆'}</span>
                </div>
            </div>`;
        });
        html += `</div>`;
    }

    content.innerHTML = html;
    document.getElementById('stats-modal').style.display = 'block';
}

function closeStatsModal() {
    document.getElementById('stats-modal').style.display = 'none';
}

function exportStats() {
    if (!lastStatsData) return;
    const blob = new Blob([JSON.stringify(lastStatsData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `simulation_stats_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
}