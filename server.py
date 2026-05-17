#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
无人艇群仿真系统 - Python后端API
提供完整的仿真控制、态势获取和救援打捞接口
"""

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Dict, List, Optional, Any
from datetime import datetime
import uvicorn
import json
import os

app = FastAPI(
    title="无人艇群仿真系统API",
    description="提供完整的仿真控制、态势获取和救援打捞接口",
    version="3.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class CommandQueue:
    def __init__(self):
        self.commands = []
        self.max_history = 200

    def add(self, command: Dict):
        self.commands.append({
            "timestamp": datetime.now().isoformat(),
            "command": command
        })
        if len(self.commands) > self.max_history:
            self.commands = self.commands[-self.max_history:]

    def get_all(self) -> List[Dict]:
        return self.commands

    def clear(self):
        self.commands = []


simulation_data = CommandQueue()
command_queue = CommandQueue()


class Waypoint(BaseModel):
    x: float
    y: float
    speed: Optional[float] = None
    altitude: Optional[float] = None


class USVControl(BaseModel):
    id: str
    speed: Optional[float] = None
    heading: Optional[float] = None


class UAVControl(BaseModel):
    id: str
    speed: Optional[float] = None
    heading: Optional[float] = None
    altitude: Optional[float] = None


class USVWaypointControl(BaseModel):
    id: str
    waypoints: List[Waypoint]


class UAVWaypointControl(BaseModel):
    id: str
    waypoints: List[Waypoint]


class ScenarioInit(BaseModel):
    global_config: Optional[Dict[str, Any]] = None
    usvs: List[Dict[str, Any]]


class QuickInitOptions(BaseModel):
    usvCount: Optional[int] = 3
    dronesPerUsv: Optional[int] = 1
    rescueCount: Optional[int] = 5
    salvageCount: Optional[int] = 3
    rescueDistance: Optional[float] = 20
    rescueTime: Optional[float] = 10
    salvageDistance: Optional[float] = 20
    salvageTime: Optional[float] = 30
    defaultWaitTime: Optional[float] = 7200
    fogEnabled: Optional[bool] = True
    simSpeed: Optional[float] = 1.0


class ConfigUpdate(BaseModel):
    config: Dict[str, Any]


class BoundaryPoints(BaseModel):
    points: List[Dict[str, float]]


class AddUSVRequest(BaseModel):
    id: Optional[str] = None
    x: Optional[float] = 0
    y: Optional[float] = 0
    heading: Optional[float] = 0
    speed: Optional[float] = 0
    drones: Optional[int] = 1


class AddRescueTargetRequest(BaseModel):
    x: Optional[float] = 0
    y: Optional[float] = 0
    waitTime: Optional[float] = 7200
    label: Optional[str] = None


class AddRescueTargetsRequest(BaseModel):
    targets: List[Dict[str, Any]]


class AddSalvageItemRequest(BaseModel):
    x: Optional[float] = 0
    y: Optional[float] = 0
    label: Optional[str] = None


class AddSalvageItemsRequest(BaseModel):
    items: List[Dict[str, Any]]


class RescueTimerRequest(BaseModel):
    targetId: Optional[str] = None


class RescueTargetAction(BaseModel):
    targetId: str
    usvId: Optional[str] = None


class SalvageItemAction(BaseModel):
    itemId: str
    usvId: Optional[str] = None


class SetDistanceTimeRequest(BaseModel):
    value: float


class CameraRequest(BaseModel):
    x: Optional[float] = None
    y: Optional[float] = None
    zoom: Optional[float] = None


class LookAtRequest(BaseModel):
    x: float
    y: float
    zoom: Optional[float] = None


class GuideLine(BaseModel):
    x1: float
    y1: float
    x2: float
    y2: float
    color: Optional[str] = 'rgba(255, 0, 0, 0.8)'
    lineWidth: Optional[float] = 2
    label: Optional[str] = ''


class GuideBox(BaseModel):
    x: float
    y: float
    width: float
    height: float
    color: Optional[str] = 'rgba(0, 255, 0, 0.6)'
    fill: Optional[bool] = False
    label: Optional[str] = ''


class GuidePoint(BaseModel):
    x: float
    y: float
    size: Optional[float] = 6
    color: Optional[str] = 'rgba(255, 165, 0, 0.9)'
    label: Optional[str] = ''


class IdRequest(BaseModel):
    id: str


@app.get("/")
async def root():
    return {
        "name": "无人艇群仿真系统API",
        "version": "3.0.0",
        "endpoints": {
            "仿真控制": {
                "POST /api/simulation/start": "开始仿真",
                "POST /api/simulation/pause": "暂停仿真",
                "POST /api/simulation/resume": "恢复仿真",
                "POST /api/simulation/reset": "重置仿真",
                "POST /api/simulation/end": "结束仿真",
                "GET /api/simulation/time": "获取仿真时间",
                "POST /api/simulation/speed": "设置仿真速度",
                "GET /api/simulation/speed": "获取仿真速度",
            },
            "场景初始化": {
                "POST /api/scenario/init": "初始化仿真场景",
                "POST /api/scenario/quick-init": "快速初始化",
                "GET /api/config": "获取当前配置",
                "POST /api/config": "更新配置",
            },
            "边界管理": {
                "GET /api/boundary": "获取边界点",
                "POST /api/boundary": "设置边界点",
            },
            "迷雾控制": {
                "POST /api/fog/enabled": "设置迷雾开关",
                "GET /api/fog/enabled": "获取迷雾状态",
                "POST /api/fog/clear": "清除迷雾",
                "POST /api/fog/detection-radius": "设置探测半径",
            },
            "摄像头": {
                "POST /api/camera/set": "设置摄像头",
                "GET /api/camera": "获取摄像头状态",
                "POST /api/camera/look-at": "聚焦到指定位置",
            },
            "USV管理": {
                "POST /api/usv/add": "添加USV",
                "DELETE /api/usv/remove/{usv_id}": "删除USV",
                "GET /api/usvs": "获取所有USV列表",
                "POST /api/usv/control": "控制USV航速和航向",
                "POST /api/usv/control-rad": "控制USV（弧度航向）",
                "POST /api/usv/stop/{usv_id}": "停止USV",
                "POST /api/usv/stop-all": "停止所有USV",
                "POST /api/usv/waypoints": "设置USV航路点",
                "DELETE /api/usv/waypoints/{usv_id}": "清除USV航路点",
            },
            "UAV管理": {
                "POST /api/uav/launch/{usv_id}": "从USV发射UAV",
                "POST /api/uav/land/{uav_id}": "UAV降落",
                "POST /api/uav/control": "控制UAV",
                "POST /api/uav/control-rad": "控制UAV（弧度航向）",
                "POST /api/uav/waypoints": "设置UAV航路点",
                "DELETE /api/uav/waypoints/{uav_id}": "清除UAV航路点",
            },
            "救援管理": {
                "POST /api/rescue/add": "添加救援目标",
                "POST /api/rescue/add-batch": "批量添加救援目标",
                "DELETE /api/rescue/remove/{target_id}": "删除救援目标",
                "POST /api/rescue/start-timer": "开始救援计时",
                "POST /api/rescue/start-all-timers": "开始所有救援计时",
                "POST /api/rescue/execute": "执行救援",
                "GET /api/rescue/list": "获取救援目标列表",
                "GET /api/rescue/{target_id}": "获取指定救援目标",
                "DELETE /api/rescue/clear": "清除所有救援目标",
                "POST /api/rescue/distance": "设置救援距离",
                "GET /api/rescue/distance": "获取救援距离",
                "POST /api/rescue/time": "设置救援时间",
                "GET /api/rescue/time": "获取救援时间",
            },
            "打捞管理": {
                "POST /api/salvage/add": "添加打捞物资",
                "POST /api/salvage/add-batch": "批量添加打捞物资",
                "DELETE /api/salvage/remove/{item_id}": "删除打捞物资",
                "POST /api/salvage/execute": "执行打捞",
                "GET /api/salvage/list": "获取打捞物资列表",
                "GET /api/salvage/{item_id}": "获取指定打捞物资",
                "DELETE /api/salvage/clear": "清除所有打捞物资",
                "POST /api/salvage/distance": "设置打捞距离",
                "GET /api/salvage/distance": "获取打捞距离",
                "POST /api/salvage/time": "设置打捞时间",
                "GET /api/salvage/time": "获取打捞时间",
            },
            "辅助工具": {
                "POST /api/guide/line": "添加辅助线",
                "POST /api/guide/box": "添加辅助框",
                "POST /api/guide/point": "添加辅助点",
                "DELETE /api/guide/{element_type}/{element_id}": "删除辅助元素",
                "DELETE /api/guide/clear/{element_type}": "清除辅助元素",
                "POST /api/guide/toggle": "切换辅助元素显示",
            },
            "数据交互": {
                "POST /api/update": "更新态势数据（前端调用）",
                "GET /api/status": "获取当前态势数据",
                "GET /api/statistics": "获取统计信息",
                "GET /api/commands": "获取待执行命令队列",
                "DELETE /api/commands": "清空命令队列",
                "WS /ws": "WebSocket实时数据推送"
            }
        }
    }


# ==================== 仿真控制 ====================

@app.post("/api/simulation/start")
async def start_simulation():
    command = {"type": "start"}
    command_queue.add(command)
    return {"success": True, "message": "仿真开始命令已发送"}


@app.post("/api/simulation/pause")
async def pause_simulation():
    command = {"type": "pause"}
    command_queue.add(command)
    return {"success": True, "message": "仿真暂停命令已发送"}


@app.post("/api/simulation/resume")
async def resume_simulation():
    command = {"type": "resume"}
    command_queue.add(command)
    return {"success": True, "message": "仿真恢复命令已发送"}


@app.post("/api/simulation/reset")
async def reset_simulation():
    command = {"type": "reset"}
    command_queue.add(command)
    return {"success": True, "message": "仿真重置命令已发送"}


@app.post("/api/simulation/end")
async def end_simulation():
    command = {"type": "endSimulation"}
    command_queue.add(command)
    return {"success": True, "message": "结束仿真命令已发送"}


@app.get("/api/simulation/time")
async def get_sim_time():
    if not simulation_data.commands:
        return {"simTime": 0}
    latest = simulation_data.commands[-1].get("command", {})
    return {"simTime": latest.get("simTime", 0)}


@app.post("/api/simulation/speed")
async def set_simulation_speed(req: SetDistanceTimeRequest):
    command = {"type": "setSimulationSpeed", "speed": req.value}
    command_queue.add(command)
    return {"success": True, "message": f"仿真速度已设置为 {req.value}x"}


@app.get("/api/simulation/speed")
async def get_simulation_speed():
    if not simulation_data.commands:
        return {"speed": 1.0}
    latest = simulation_data.commands[-1].get("command", {})
    config = latest.get("config", {})
    return {"speed": config.get("simSpeed", 1.0)}


# ==================== 场景初始化 ====================

@app.post("/api/scenario/init")
async def init_scenario(scenario: ScenarioInit):
    command = {
        "type": "init_scenario",
        "data": {
            "global": scenario.global_config or {},
            "usvs": scenario.usvs
        }
    }
    command_queue.add(command)
    return {
        "success": True,
        "message": "场景初始化命令已添加到队列",
        "usv_count": len(scenario.usvs)
    }


@app.post("/api/scenario/quick-init")
async def quick_init(options: QuickInitOptions):
    command = {
        "type": "quickInit",
        "options": options.dict()
    }
    command_queue.add(command)
    return {"success": True, "message": "快速初始化命令已发送", "options": options.dict()}


@app.get("/api/config")
async def get_config():
    if not simulation_data.commands:
        return JSONResponse(content={})
    latest = simulation_data.commands[-1].get("command", {})
    return JSONResponse(content=latest.get("config", {}))


@app.post("/api/config")
async def set_config(req: ConfigUpdate):
    command = {"type": "setConfig", "config": req.config}
    command_queue.add(command)
    return {"success": True, "message": "配置更新命令已发送"}


# ==================== 边界管理 ====================

@app.get("/api/boundary")
async def get_boundary_points():
    if not simulation_data.commands:
        return JSONResponse(content={"points": []})
    latest = simulation_data.commands[-1].get("command", {})
    return JSONResponse(content={"points": latest.get("boundaryPoints", [])})


@app.post("/api/boundary")
async def set_boundary_points(req: BoundaryPoints):
    if len(req.points) != 4:
        raise HTTPException(status_code=400, detail="Must provide exactly 4 boundary points")
    command = {"type": "setBoundaryPoints", "points": req.points}
    command_queue.add(command)
    return {"success": True, "message": "边界点已设置"}


# ==================== 迷雾控制 ====================

@app.post("/api/fog/enabled")
async def set_fog_enabled(req: SetDistanceTimeRequest):
    command = {"type": "setFogEnabled", "enabled": bool(req.value)}
    command_queue.add(command)
    return {"success": True, "message": f"迷雾已{'开启' if req.value else '关闭'}"}


@app.get("/api/fog/enabled")
async def get_fog_enabled():
    if not simulation_data.commands:
        return {"enabled": True}
    latest = simulation_data.commands[-1].get("command", {})
    config = latest.get("config", {})
    return {"enabled": config.get("fog", {}).get("enabled", True)}


@app.post("/api/fog/clear")
async def clear_fog():
    command = {"type": "clearFog"}
    command_queue.add(command)
    return {"success": True, "message": "迷雾已清除"}


@app.post("/api/fog/detection-radius")
async def set_fog_detection_radius(req: SetDistanceTimeRequest):
    command = {"type": "setFogDetectionRadius", "radius": req.value}
    command_queue.add(command)
    return {"success": True, "message": f"探测半径已设置为 {req.value}m"}


# ==================== 摄像头 ====================

@app.post("/api/camera/set")
async def set_camera(req: CameraRequest):
    command = {"type": "setCamera"}
    if req.x is not None:
        command["x"] = req.x
    if req.y is not None:
        command["y"] = req.y
    if req.zoom is not None:
        command["zoom"] = req.zoom
    command_queue.add(command)
    return {"success": True, "message": "摄像头设置命令已发送"}


@app.get("/api/camera")
async def get_camera():
    if not simulation_data.commands:
        return {"x": 0, "y": 0, "zoom": 1}
    latest = simulation_data.commands[-1].get("command", {})
    return JSONResponse(content=latest.get("camera", {"x": 0, "y": 0, "zoom": 1}))


@app.post("/api/camera/look-at")
async def look_at(req: LookAtRequest):
    command = {"type": "lookAt", "x": req.x, "y": req.y}
    if req.zoom is not None:
        command["zoom"] = req.zoom
    command_queue.add(command)
    return {"success": True, "message": f"聚焦到 ({req.x}, {req.y})"}


# ==================== USV管理 ====================

@app.post("/api/usv/add")
async def add_usv(req: AddUSVRequest):
    command = {
        "type": "addUSV",
        "id": req.id,
        "x": req.x,
        "y": req.y,
        "heading": req.heading,
        "speed": req.speed,
        "drones": req.drones
    }
    command_queue.add(command)
    return {"success": True, "message": f"USV {req.id} 添加命令已发送"}


@app.delete("/api/usv/remove/{usv_id}")
async def remove_usv(usv_id: str):
    command = {"type": "removeUSV", "id": usv_id}
    command_queue.add(command)
    return {"success": True, "message": f"USV {usv_id} 删除命令已发送"}


@app.get("/api/usvs")
async def get_all_usvs():
    if not simulation_data.commands:
        return JSONResponse(content={"usvs": []})
    latest = simulation_data.commands[-1].get("command", {})
    return JSONResponse(content={"usvs": latest.get("usvs", [])})


@app.post("/api/usv/control")
async def control_usv(control: USVControl):
    command = {
        "type": "controlUSV",
        "id": control.id,
        "speed": control.speed,
        "heading": control.heading
    }
    command_queue.add(command)
    return {"success": True, "message": f"USV {control.id} 控制命令已发送", "command": command}


@app.post("/api/usv/control-rad")
async def control_usv_rad(control: USVControl):
    command = {
        "type": "controlUSVRad",
        "id": control.id,
        "speed": control.speed,
        "heading": control.heading
    }
    command_queue.add(command)
    return {"success": True, "message": f"USV {control.id} 控制命令已发送(弧度)", "command": command}


@app.post("/api/usv/stop/{usv_id}")
async def stop_usv(usv_id: str):
    command = {"type": "stopUSV", "id": usv_id}
    command_queue.add(command)
    return {"success": True, "message": f"USV {usv_id} 停止命令已发送"}


@app.post("/api/usv/stop-all")
async def stop_all_usvs():
    command = {"type": "stopAllUSVs"}
    command_queue.add(command)
    return {"success": True, "message": "所有USV停止命令已发送"}


@app.post("/api/usv/waypoints")
async def set_usv_waypoints(control: USVWaypointControl):
    waypoints_data = [wp.dict() for wp in control.waypoints]
    command = {
        "type": "usv_waypoints",
        "id": control.id,
        "waypoints": waypoints_data
    }
    command_queue.add(command)
    return {"success": True, "message": f"USV {control.id} 航路点设置成功", "waypoint_count": len(waypoints_data)}


@app.delete("/api/usv/waypoints/{usv_id}")
async def clear_usv_waypoints(usv_id: str):
    command = {"type": "clear_usv_waypoints", "id": usv_id}
    command_queue.add(command)
    return {"success": True, "message": f"USV {usv_id} 航路点已清除"}


# ==================== UAV管理 ====================

@app.post("/api/uav/launch/{usv_id}")
async def launch_uav(usv_id: str):
    uav_id = None
    if simulation_data.commands:
        latest = simulation_data.commands[-1].get("command", {})
        uavs = latest.get("uavs", [])
        for uav in uavs:
            if uav.get("usvId") == usv_id and not uav.get("isFlying"):
                uav_id = uav.get("id")
                break
    command = {"type": "launch_uav", "usv_id": usv_id}
    command_queue.add(command)
    return {"success": True, "message": f"从 {usv_id} 发射UAV命令已发送", "uavId": uav_id}


@app.post("/api/uav/land/{uav_id}")
async def land_uav(uav_id: str, target_usv_id: Optional[str] = None):
    command = {"type": "land_uav", "uav_id": uav_id, "target_usv_id": target_usv_id}
    command_queue.add(command)
    return {"success": True, "message": f"UAV {uav_id} 降落命令已发送"}


@app.post("/api/uav/control")
async def control_uav(control: UAVControl):
    command = {
        "type": "controlUAV",
        "id": control.id,
        "speed": control.speed,
        "heading": control.heading,
        "altitude": control.altitude
    }
    command_queue.add(command)
    return {"success": True, "message": f"UAV {control.id} 控制命令已发送", "command": command}


@app.post("/api/uav/control-rad")
async def control_uav_rad(control: UAVControl):
    command = {
        "type": "controlUAVRad",
        "id": control.id,
        "speed": control.speed,
        "heading": control.heading,
        "altitude": control.altitude
    }
    command_queue.add(command)
    return {"success": True, "message": f"UAV {control.id} 控制命令已发送(弧度)", "command": command}


@app.get("/api/uavs")
async def get_all_uavs():
    if not simulation_data.commands:
        return JSONResponse(content={"uavs": []})
    latest = simulation_data.commands[-1].get("command", {})
    return JSONResponse(content={"uavs": latest.get("uavs", [])})


@app.post("/api/uav/waypoints")
async def set_uav_waypoints(control: UAVWaypointControl):
    waypoints_data = [wp.dict() for wp in control.waypoints]
    command = {
        "type": "uav_waypoints",
        "id": control.id,
        "waypoints": waypoints_data
    }
    command_queue.add(command)
    return {"success": True, "message": f"UAV {control.id} 航路点设置成功", "waypoint_count": len(waypoints_data)}


@app.delete("/api/uav/waypoints/{uav_id}")
async def clear_uav_waypoints(uav_id: str):
    command = {"type": "clear_uav_waypoints", "id": uav_id}
    command_queue.add(command)
    return {"success": True, "message": f"UAV {uav_id} 航路点已清除"}


# ==================== 救援管理 ====================

@app.post("/api/rescue/add")
async def add_rescue_target(req: AddRescueTargetRequest):
    command = {
        "type": "addRescueTarget",
        "x": req.x,
        "y": req.y,
        "waitTime": req.waitTime,
        "label": req.label
    }
    command_queue.add(command)
    return {"success": True, "message": "救援目标添加命令已发送"}


@app.post("/api/rescue/add-batch")
async def add_rescue_targets(req: AddRescueTargetsRequest):
    command = {"type": "addRescueTargets", "targets": req.targets}
    command_queue.add(command)
    return {"success": True, "message": f"批量添加 {len(req.targets)} 个救援目标命令已发送"}


@app.delete("/api/rescue/remove/{target_id}")
async def remove_rescue_target(target_id: str):
    command = {"type": "removeRescueTarget", "id": target_id}
    command_queue.add(command)
    return {"success": True, "message": f"救援目标 {target_id} 删除命令已发送"}


@app.post("/api/rescue/start-timer")
async def start_rescue_timer(req: RescueTimerRequest):
    command = {"type": "startRescueTimer", "targetId": req.targetId}
    command_queue.add(command)
    return {"success": True, "message": "救援计时开始命令已发送"}


@app.post("/api/rescue/start-all-timers")
async def start_all_rescue_timers():
    command = {"type": "startAllRescueTimers"}
    command_queue.add(command)
    return {"success": True, "message": "所有救援计时开始命令已发送"}


@app.post("/api/rescue/execute")
async def rescue_target(req: RescueTargetAction):
    command = {"type": "rescueTarget", "targetId": req.targetId, "usvId": req.usvId}
    command_queue.add(command)
    return {"success": True, "message": f"救援目标 {req.targetId} 命令已发送"}


@app.get("/api/rescue/list")
async def get_rescue_targets():
    if not simulation_data.commands:
        return JSONResponse(content={"targets": []})
    latest = simulation_data.commands[-1].get("command", {})
    return JSONResponse(content={"targets": latest.get("rescueTargets", [])})


@app.post("/api/rescue/distance")
async def set_rescue_distance(req: SetDistanceTimeRequest):
    command = {"type": "setRescueDistance", "value": req.value}
    command_queue.add(command)
    return {"success": True, "message": f"救援距离已设置为 {req.value}m"}


@app.get("/api/rescue/distance")
async def get_rescue_distance():
    if not simulation_data.commands:
        return {"distance": 20}
    latest = simulation_data.commands[-1].get("command", {})
    config = latest.get("config", {})
    return {"distance": config.get("rescue", {}).get("distance", 20)}


@app.post("/api/rescue/time")
async def set_rescue_time(req: SetDistanceTimeRequest):
    command = {"type": "setRescueTime", "value": req.value}
    command_queue.add(command)
    return {"success": True, "message": f"救援时间已设置为 {req.value}s"}


@app.get("/api/rescue/time")
async def get_rescue_time():
    if not simulation_data.commands:
        return {"time": 10}
    latest = simulation_data.commands[-1].get("command", {})
    config = latest.get("config", {})
    return {"time": config.get("rescue", {}).get("time", 10)}


@app.get("/api/rescue/{target_id}")
async def get_rescue_target(target_id: str):
    if not simulation_data.commands:
        raise HTTPException(status_code=404, detail="No simulation data available")
    latest = simulation_data.commands[-1].get("command", {})
    targets = latest.get("rescueTargets", [])
    target = next((t for t in targets if t.get("id") == target_id), None)
    if not target:
        raise HTTPException(status_code=404, detail=f"Rescue target {target_id} not found")
    return JSONResponse(content=target)


@app.delete("/api/rescue/clear")
async def clear_rescue_targets():
    command = {"type": "clearRescueTargets"}
    command_queue.add(command)
    return {"success": True, "message": "所有救援目标已清除"}


# ==================== 打捞管理 ====================

@app.post("/api/salvage/add")
async def add_salvage_item(req: AddSalvageItemRequest):
    command = {
        "type": "addSalvageItem",
        "x": req.x,
        "y": req.y,
        "label": req.label
    }
    command_queue.add(command)
    return {"success": True, "message": "打捞物资添加命令已发送"}


@app.post("/api/salvage/add-batch")
async def add_salvage_items(req: AddSalvageItemsRequest):
    command = {"type": "addSalvageItems", "items": req.items}
    command_queue.add(command)
    return {"success": True, "message": f"批量添加 {len(req.items)} 个打捞物资命令已发送"}


@app.delete("/api/salvage/remove/{item_id}")
async def remove_salvage_item(item_id: str):
    command = {"type": "removeSalvageItem", "id": item_id}
    command_queue.add(command)
    return {"success": True, "message": f"打捞物资 {item_id} 删除命令已发送"}


@app.post("/api/salvage/execute")
async def salvage_item(req: SalvageItemAction):
    command = {"type": "salvageItem", "itemId": req.itemId, "usvId": req.usvId}
    command_queue.add(command)
    return {"success": True, "message": f"打捞物资 {req.itemId} 命令已发送"}


@app.get("/api/salvage/list")
async def get_salvage_items():
    if not simulation_data.commands:
        return JSONResponse(content={"items": []})
    latest = simulation_data.commands[-1].get("command", {})
    return JSONResponse(content={"items": latest.get("salvageItems", [])})


@app.post("/api/salvage/distance")
async def set_salvage_distance(req: SetDistanceTimeRequest):
    command = {"type": "setSalvageDistance", "value": req.value}
    command_queue.add(command)
    return {"success": True, "message": f"打捞距离已设置为 {req.value}m"}


@app.get("/api/salvage/distance")
async def get_salvage_distance():
    if not simulation_data.commands:
        return {"distance": 20}
    latest = simulation_data.commands[-1].get("command", {})
    config = latest.get("config", {})
    return {"distance": config.get("salvage", {}).get("distance", 20)}


@app.post("/api/salvage/time")
async def set_salvage_time(req: SetDistanceTimeRequest):
    command = {"type": "setSalvageTime", "value": req.value}
    command_queue.add(command)
    return {"success": True, "message": f"打捞时间已设置为 {req.value}s"}


@app.get("/api/salvage/time")
async def get_salvage_time():
    if not simulation_data.commands:
        return {"time": 30}
    latest = simulation_data.commands[-1].get("command", {})
    config = latest.get("config", {})
    return {"time": config.get("salvage", {}).get("time", 30)}


@app.get("/api/salvage/{item_id}")
async def get_salvage_item(item_id: str):
    if not simulation_data.commands:
        raise HTTPException(status_code=404, detail="No simulation data available")
    latest = simulation_data.commands[-1].get("command", {})
    items = latest.get("salvageItems", [])
    item = next((t for t in items if t.get("id") == item_id), None)
    if not item:
        raise HTTPException(status_code=404, detail=f"Salvage item {item_id} not found")
    return JSONResponse(content=item)


@app.delete("/api/salvage/clear")
async def clear_salvage_items():
    command = {"type": "clearSalvageItems"}
    command_queue.add(command)
    return {"success": True, "message": "所有打捞物资已清除"}


# ==================== 辅助工具 ====================

@app.post("/api/guide/line")
async def add_guide_line(line: GuideLine):
    command = {"type": "add_guide_line", "data": line.dict()}
    command_queue.add(command)
    return {"success": True, "message": "辅助线添加成功"}


@app.post("/api/guide/box")
async def add_guide_box(box: GuideBox):
    command = {"type": "add_guide_box", "data": box.dict()}
    command_queue.add(command)
    return {"success": True, "message": "辅助框添加成功"}


@app.post("/api/guide/point")
async def add_guide_point(point: GuidePoint):
    command = {"type": "add_guide_point", "data": point.dict()}
    command_queue.add(command)
    return {"success": True, "message": "辅助点添加成功"}


@app.delete("/api/guide/{element_type}/{element_id}")
async def remove_guide_element(element_type: str, element_id: str):
    command = {"type": "remove_guide_element", "element_type": element_type, "id": element_id}
    command_queue.add(command)
    return {"success": True, "message": f"{element_type} 已删除"}


@app.delete("/api/guide/clear/{element_type}")
async def clear_guide_elements(element_type: str):
    command = {"type": "clear_guides", "element_type": element_type}
    command_queue.add(command)
    return {"success": True, "message": f"{element_type} 辅助元素已清除"}


@app.post("/api/guide/toggle")
async def toggle_guide_display():
    command = {"type": "toggle_guides"}
    command_queue.add(command)
    return {"success": True, "message": "辅助元素显示切换"}


# ==================== 数据交互 ====================

@app.post("/api/update")
async def update_simulation_data(data: Dict[str, Any]):
    simulation_data.add(data)
    pending_commands = command_queue.get_all()
    return {"success": True, "pending_commands": len(pending_commands), "commands": pending_commands}


@app.get("/api/status")
async def get_status():
    if not simulation_data.commands:
        return JSONResponse(content={})
    latest = simulation_data.commands[-1]
    return JSONResponse(content=latest.get("command") or latest)


@app.get("/api/statistics")
async def get_statistics():
    if not simulation_data.commands:
        return JSONResponse(content={})
    latest = simulation_data.commands[-1].get("command", {})
    return JSONResponse(content=latest.get("statistics", {}))


@app.get("/api/commands")
async def get_commands():
    commands = command_queue.get_all()
    return JSONResponse(content={"count": len(commands), "commands": commands})


@app.delete("/api/commands")
async def clear_commands():
    command_queue.clear()
    return {"success": True, "message": "命令队列已清空"}


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            data = await websocket.receive_text()
            try:
                message = json.loads(data)
                if message.get("type") == "update":
                    simulation_data.add(message.get("data", {}))
                    pending_commands = command_queue.get_all()
                    await websocket.send_json({"success": True, "commands": pending_commands})
                else:
                    command_queue.add(message)
                    await websocket.send_json({"success": True})
            except json.JSONDecodeError:
                await websocket.send_json({"error": "Invalid JSON"})
    except WebSocketDisconnect:
        pass


if __name__ == "__main__":
    config_path = None
    script_dir = os.path.dirname(os.path.abspath(__file__))
    search_paths = [
        os.path.join(os.getcwd(), "config.json"),
        os.path.join(script_dir, "..", "config.json"),
        os.path.join(script_dir, "config.json"),
    ]
    for p in search_paths:
        if os.path.exists(p):
            config_path = os.path.abspath(p)
            break

    server_host = "0.0.0.0"
    server_port = 8000

    if config_path:
        try:
            with open(config_path, 'r', encoding='utf-8') as f:
                cfg = json.load(f)
            server_cfg = cfg.get("server", {})
            server_host = server_cfg.get("host", "0.0.0.0")
            server_port = server_cfg.get("port", 8000)
        except Exception:
            pass

    print("=" * 60)
    print("无人艇群仿真系统 - Python后端API v3.0")
    print("=" * 60)
    print()
    print(f"🚀 启动服务器... ({server_host}:{server_port})")
    print(f"📡 API文档: http://localhost:{server_port}/docs")
    print(f"📡 备用文档: http://localhost:{server_port}/redoc")
    print()
    print("主要接口:")
    print("  POST /api/simulation/start    - 开始仿真")
    print("  POST /api/simulation/pause    - 暂停仿真")
    print("  POST /api/scenario/init       - 初始化场景")
    print("  POST /api/scenario/quick-init - 快速初始化")
    print("  POST /api/usv/control         - 控制USV")
    print("  POST /api/usv/waypoints       - 设置USV航路点")
    print("  POST /api/uav/control         - 控制UAV")
    print("  POST /api/uav/waypoints       - 设置UAV航路点")
    print("  POST /api/rescue/add          - 添加救援目标")
    print("  POST /api/salvage/add         - 添加打捞物资")
    print("  GET  /api/statistics          - 获取统计信息")
    print("  WS   /ws                      - WebSocket实时交互")
    print()
    print("=" * 60)

    uvicorn.run(app, host=server_host, port=server_port, log_level="info")
