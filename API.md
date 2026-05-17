# 无人艇群仿真系统 - Python客户端接口文档

## 1. 概述

`client.py` 是无人艇群仿真系统的交互式Python控制台客户端，通过HTTP REST API与后端服务通信，提供场景初始化、载体控制、航路点管理、救援打捞操作等全部仿真功能。

### 连接配置

客户端启动时自动从 `config.json` 读取后端地址，查找顺序：
1. 当前工作目录 `config.json`
2. 脚本上级目录 `../config.json`
3. 脚本同目录 `config.json`

默认连接地址：`http://localhost:8000`

### 使用方式

```bash
# 交互式模式
python client.py

# 从场景文件启动
python client.py scenarios/default.json
```

---

## 2. SimulationClient 类

### 构造函数

```python
client = SimulationClient()
```

自动连接后端服务，设置 `self.connected` 标志。

---

## 3. 接口详细说明

### 3.1 仿真控制

#### start_simulation()

启动仿真。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/simulation/start` |
| 参数 | 无 |
| 返回 | `bool` - 是否成功 |

```python
client.start_simulation()
```

#### pause_simulation()

暂停仿真。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/simulation/pause` |
| 参数 | 无 |
| 返回 | `bool` - 是否成功 |

```python
client.pause_simulation()
```

#### resume_simulation()

恢复仿真。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/simulation/resume` |
| 参数 | 无 |
| 返回 | `bool` - 是否成功 |

```python
client.resume_simulation()
```

#### reset_simulation()

重置仿真，清除所有实体和状态。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/simulation/reset` |
| 参数 | 无 |
| 返回 | `bool` - 是否成功 |

```python
client.reset_simulation()
```

#### end_simulation()

结束仿真并返回统计报告。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/simulation/end` |
| 参数 | 无 |
| 返回 | `bool` - 是否成功 |

```python
client.end_simulation()
```

#### get_sim_time()

获取当前仿真时间。

| 项目 | 说明 |
|------|------|
| 请求 | `GET /api/simulation/time` |
| 参数 | 无 |
| 返回 | `float` - 仿真时间（秒） |

```python
t = client.get_sim_time()
```

#### set_simulation_speed(speed)

设置仿真速度倍率。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/simulation/speed` |
| 参数 | `speed: float` - 速度倍率（0.1~10） |
| 返回 | `bool` - 是否成功 |

```python
client.set_simulation_speed(2.0)
```

---

### 3.2 场景初始化

#### init_scenario(scenario_data)

初始化场景配置。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/scenario/init` |
| 参数 | `scenario_data: Dict` - 场景配置 |
| 返回 | `bool` - 是否成功 |

**场景配置格式**：

```python
scenario = {
    "global_config": {
        "bounds": 500,           # 活动范围（米）
        "simSpeed": 1.0,         # 仿真速度倍率
        "maxDrones": 2,          # 每艇最大载机数
        "fog": True,             # 是否启用迷雾
        "usvDetectionRadius": 80, # USV探测半径
        "uavDetectionRadius": 150,# UAV探测半径
        "rescueDistance": 20,     # 救援距离
        "rescueTime": 10,        # 救援耗时
        "salvageDistance": 20,    # 打捞距离
        "salvageTime": 30        # 打捞耗时
    },
    "usvs": [
        {
            "id": 1,
            "x": 0, "y": 100,
            "heading": 0,        # 航向（度，0=北）
            "speed": 0,
            "drones": 2,
            "waypoints": [
                {"x": 100, "y": 100, "speed": 8},
                {"x": 200, "y": -50, "speed": 10}
            ]
        }
    ]
}
client.init_scenario(scenario)
```

#### quick_init(options)

快速初始化场景，自动生成随机位置的目标。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/scenario/quick-init` |
| 参数 | `options: Dict` - 可选参数 |
| 返回 | `bool` - 是否成功 |

**可选参数**：

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| usvCount | int | 3 | 无人艇数量 |
| boundsX | int | 500 | X方向范围 |
| boundsY | int | 500 | Y方向范围 |
| usvSpacing | int | 40 | USV间距 |
| rescueCount | int | 0 | 救援目标数量 |
| salvageCount | int | 0 | 打捞物资数量 |
| defaultWaitTime | int | 60 | 默认等待时间（秒） |
| simSpeed | float | 1 | 仿真速度 |
| fogEnabled | bool | True | 迷雾开关 |
| maxDrones | int | 2 | 每艇载机数 |
| usvMaxSpeed | float | 15 | USV最大速度 |
| uavMaxSpeed | float | 50 | UAV最大速度 |
| rescueDistance | float | 20 | 救援距离 |
| rescueTime | float | 10 | 救援耗时 |
| salvageDistance | float | 20 | 打捞距离 |
| salvageTime | float | 30 | 打捞耗时 |

```python
client.quick_init({
    "usvCount": 4,
    "rescueCount": 5,
    "salvageCount": 3,
    "fogEnabled": True
})
```

---

### 3.3 配置管理

#### get_config()

获取当前仿真配置。

| 项目 | 说明 |
|------|------|
| 请求 | `GET /api/config` |
| 参数 | 无 |
| 返回 | `Dict | None` - 配置字典 |

```python
config = client.get_config()
```

#### set_config(config)

更新仿真配置。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/config` |
| 参数 | `config: Dict` - 配置项 |
| 返回 | `bool` - 是否成功 |

```python
client.set_config({
    "simulationSpeed": 2.0,
    "usvMaxSpeed": 20,
    "fog": {"enabled": True, "usvDetectionRadius": 100}
})
```

---

### 3.4 边界管理

#### get_boundary_points()

获取四边形边界点。

| 项目 | 说明 |
|------|------|
| 请求 | `GET /api/boundary` |
| 参数 | 无 |
| 返回 | `List[Dict] | None` - 4个边界点 [{x, y}, ...] |

```python
points = client.get_boundary_points()
```

#### set_boundary_points(points)

设置四边形边界点。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/boundary` |
| 参数 | `points: List[Dict]` - 4个边界点 |
| 返回 | `bool` - 是否成功 |

```python
client.set_boundary_points([
    {"x": -500, "y": -500},
    {"x": 500, "y": -500},
    {"x": 500, "y": 500},
    {"x": -500, "y": 500}
])
```

---

### 3.5 迷雾控制

#### set_fog_enabled(enabled)

启用/禁用迷雾。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/fog/enabled` |
| 参数 | `enabled: bool` - 是否启用 |
| 返回 | `bool` - 是否成功 |

```python
client.set_fog_enabled(True)
```

#### clear_fog()

清除所有迷雾（全部区域变为已探索）。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/fog/clear` |
| 参数 | 无 |
| 返回 | `bool` - 是否成功 |

```python
client.clear_fog()
```

---

### 3.6 摄像头控制

#### set_camera(x, y, zoom)

设置摄像头位置和缩放。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/camera/set` |
| 参数 | `x: float` - X坐标（可选）<br>`y: float` - Y坐标（可选）<br>`zoom: float` - 缩放级别0.01~5（可选） |
| 返回 | `bool` - 是否成功 |

```python
client.set_camera(x=100, y=200, zoom=1.5)
```

#### look_at(x, y, zoom)

将摄像头聚焦到指定位置。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/camera/look-at` |
| 参数 | `x: float` - X坐标<br>`y: float` - Y坐标<br>`zoom: float` - 缩放级别（可选） |
| 返回 | `bool` - 是否成功 |

```python
client.look_at(100, 200, zoom=2.0)
```

---

### 3.7 USV管理

#### add_usv(id, x, y, heading, speed, drones)

添加无人艇。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/usv/add` |
| 参数 | `id: str` - USV标识（可选，自动生成）<br>`x: float` - X坐标（默认0）<br>`y: float` - Y坐标（默认0）<br>`heading: float` - 航向度数（默认0）<br>`speed: float` - 初始速度（默认0）<br>`drones: int` - 载机数量（默认1） |
| 返回 | `bool` - 是否成功 |

```python
client.add_usv(id="USV-4", x=100, y=50, heading=45, speed=5, drones=2)
```

#### remove_usv(usv_id)

移除无人艇。

| 项目 | 说明 |
|------|------|
| 请求 | `DELETE /api/usv/remove/{usv_id}` |
| 参数 | `usv_id: str` - USV标识 |
| 返回 | `bool` - 是否成功 |

```python
client.remove_usv("USV-4")
```

#### stop_usv(usv_id)

停止指定USV（速度设为0）。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/usv/stop/{usv_id}` |
| 参数 | `usv_id: str` - USV标识 |
| 返回 | `bool` - 是否成功 |

```python
client.stop_usv("USV-1")
```

#### stop_all_usvs()

停止所有USV。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/usv/stop-all` |
| 参数 | 无 |
| 返回 | `bool` - 是否成功 |

```python
client.stop_all_usvs()
```

---

### 3.8 平台控制

#### control_usv(usv_id, speed, heading)

控制USV航速和航向。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/usv/control` |
| 参数 | `usv_id: str` - USV标识<br>`speed: float` - 目标速度m/s（可选）<br>`heading: float` - 目标航向度数（可选，0=北，顺时针） |
| 返回 | `bool` - 是否成功 |

```python
client.control_usv("USV-1", speed=10, heading=90)
```

#### control_uav(uav_id, speed, heading, altitude)

控制UAV航速、航向和高度。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/uav/control` |
| 参数 | `uav_id: str` - UAV标识<br>`speed: float` - 目标速度m/s（可选）<br>`heading: float` - 目标航向度数（可选）<br>`altitude: float` - 目标高度m（可选，最低3m） |
| 返回 | `bool` - 是否成功 |

```python
client.control_uav("UAV-1", speed=30, heading=180, altitude=80)
```

---

### 3.9 航路点管理

#### set_usv_waypoints(usv_id, waypoints)

设置USV航路点，USV将按顺序自动导航。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/usv/waypoints` |
| 参数 | `usv_id: str` - USV标识<br>`waypoints: List[Dict]` - 航路点列表 |
| 返回 | `bool` - 是否成功 |

**航路点格式**：

| 字段 | 类型 | 说明 |
|------|------|------|
| x | float | X坐标（米） |
| y | float | Y坐标（米） |
| speed | float | 经过速度m/s（可选） |

```python
client.set_usv_waypoints("USV-1", [
    {"x": 100, "y": 100, "speed": 8},
    {"x": 200, "y": 50, "speed": 10},
    {"x": 0, "y": 0}
])
```

#### set_uav_waypoints(uav_id, waypoints)

设置UAV航路点（UAV必须处于飞行状态）。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/uav/waypoints` |
| 参数 | `uav_id: str` - UAV标识<br>`waypoints: List[Dict]` - 航路点列表 |
| 返回 | `bool` - 是否成功 |

**航路点格式**：

| 字段 | 类型 | 说明 |
|------|------|------|
| x | float | X坐标（米） |
| y | float | Y坐标（米） |
| altitude | float | 目标高度m（可选） |
| speed | float | 经过速度m/s（可选） |

```python
client.set_uav_waypoints("UAV-1", [
    {"x": 100, "y": 100, "altitude": 80, "speed": 25},
    {"x": 200, "y": 50, "altitude": 100}
])
```

#### clear_waypoints(platform_type, platform_id)

清除载体航路点。

| 项目 | 说明 |
|------|------|
| 请求 | `DELETE /api/{platform_type}/waypoints/{platform_id}` |
| 参数 | `platform_type: str` - "usv" 或 "uav"<br>`platform_id: str` - 平台标识 |
| 返回 | `bool` - 是否成功 |

```python
client.clear_waypoints("usv", "USV-1")
client.clear_waypoints("uav", "UAV-1")
```

---

### 3.10 无人机操作

#### launch_uav(usv_id)

从指定USV发射无人机，返回无人机ID。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/uav/launch/{usv_id}` |
| 参数 | `usv_id: str` - USV标识 |
| 返回 | `Optional[str]` - 成功返回无人机ID（如"UAV-1"），失败返回None |

**前提**：USV上必须有可用无人机（droneCount > 0）。

```python
uav_id = client.launch_uav("USV-1")
if uav_id:
    client.control_uav(uav_id, speed=30, heading=90)
    client.land_uav(uav_id)
```

#### land_uav(uav_id, target_usv_id)

降落无人机到指定USV。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/uav/land/{uav_id}` |
| 参数 | `uav_id: str` - UAV标识<br>`target_usv_id: str` - 目标USV标识（可选，不指定则自动选择最近的可用USV） |
| 返回 | `bool` - 是否成功 |

```python
client.land_uav("UAV-1")
client.land_uav("UAV-1", "USV-2")
```

---

### 3.11 救援管理

#### add_rescue_target(x, y, wait_time, label)

添加救援目标。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/rescue/add` |
| 参数 | `x: float` - X坐标<br>`y: float` - Y坐标<br>`wait_time: float` - 等待时限（秒，默认7200）<br>`label: str` - 标签（可选） |
| 返回 | `bool` - 是否成功 |

```python
client.add_rescue_target(x=100, y=200, wait_time=300, label="人员1")
```

#### add_rescue_targets(targets)

批量添加救援目标。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/rescue/add-batch` |
| 参数 | `targets: List[Dict]` - 目标列表，每项含x/y/waitTime/label |
| 返回 | `bool` - 是否成功 |

```python
client.add_rescue_targets([
    {"x": 100, "y": 200, "waitTime": 300, "label": "人员1"},
    {"x": -50, "y": 150, "waitTime": 600, "label": "人员2"}
])
```

#### remove_rescue_target(target_id)

移除救援目标。

| 项目 | 说明 |
|------|------|
| 请求 | `DELETE /api/rescue/remove/{target_id}` |
| 参数 | `target_id: str` - 目标标识 |
| 返回 | `bool` - 是否成功 |

```python
client.remove_rescue_target("rescue_1")
```

#### start_rescue_timer(target_id)

启动指定救援目标的计时器。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/rescue/start-timer` |
| 参数 | `target_id: str` - 目标标识（可选，None则不启动） |
| 返回 | `bool` - 是否成功 |

```python
client.start_rescue_timer("rescue_1")
```

#### start_all_rescue_timers()

启动所有等待中目标的计时器。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/rescue/start-all-timers` |
| 参数 | 无 |
| 返回 | `bool` - 是否成功 |

```python
client.start_all_rescue_timers()
```

#### get_rescue_targets()

获取所有救援目标列表。

| 项目 | 说明 |
|------|------|
| 请求 | `GET /api/rescue/list` |
| 参数 | 无 |
| 返回 | `List[Dict] | None` - 目标列表 |

**返回字段**：

| 字段 | 类型 | 说明 |
|------|------|------|
| id | str | 目标标识 |
| x | float | X坐标 |
| y | float | Y坐标 |
| label | str | 标签 |
| status | str | 状态：waiting/timing/rescued/expired |
| elapsed | float | 已等待时间 |
| remaining | float | 剩余等待时间 |
| rescueProgress | float | 救援进度（0~rescueTime） |

```python
targets = client.get_rescue_targets()
```

#### clear_rescue_targets()

清除所有救援目标。

| 项目 | 说明 |
|------|------|
| 请求 | `DELETE /api/rescue/clear` |
| 参数 | 无 |
| 返回 | `bool` - 是否成功 |

```python
client.clear_rescue_targets()
```

#### set_rescue_distance(distance) / get_rescue_distance()

设置/获取救援距离。

| 项目 | 说明 |
|------|------|
| 请求 | `POST/GET /api/rescue/distance` |
| 参数 | `distance: float` - 距离（米） |
| 返回 | set: `bool` / get: `float` |

```python
client.set_rescue_distance(25)
d = client.get_rescue_distance()
```

#### set_rescue_time(time_val) / get_rescue_time()

设置/获取救援所需时间。

| 项目 | 说明 |
|------|------|
| 请求 | `POST/GET /api/rescue/time` |
| 参数 | `time_val: float` - 时间（秒） |
| 返回 | set: `bool` / get: `float` |

```python
client.set_rescue_time(15)
t = client.get_rescue_time()
```

---

### 3.12 打捞管理

#### add_salvage_item(x, y, label)

添加打捞物资。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/salvage/add` |
| 参数 | `x: float` - X坐标<br>`y: float` - Y坐标<br>`label: str` - 标签（可选） |
| 返回 | `bool` - 是否成功 |

```python
client.add_salvage_item(x=80, y=-30, label="物资1")
```

#### add_salvage_items(items)

批量添加打捞物资。

| 项目 | 说明 |
|------|------|
| 请求 | `POST /api/salvage/add-batch` |
| 参数 | `items: List[Dict]` - 物资列表，每项含x/y/label |
| 返回 | `bool` - 是否成功 |

```python
client.add_salvage_items([
    {"x": 80, "y": -30, "label": "物资1"},
    {"x": -120, "y": 60, "label": "物资2"}
])
```

#### remove_salvage_item(item_id)

移除打捞物资。

| 项目 | 说明 |
|------|------|
| 请求 | `DELETE /api/salvage/remove/{item_id}` |
| 参数 | `item_id: str` - 物资标识 |
| 返回 | `bool` - 是否成功 |

```python
client.remove_salvage_item("salvage_1")
```

#### get_salvage_items()

获取所有打捞物资列表。

| 项目 | 说明 |
|------|------|
| 请求 | `GET /api/salvage/list` |
| 参数 | 无 |
| 返回 | `List[Dict] | None` - 物资列表 |

**返回字段**：

| 字段 | 类型 | 说明 |
|------|------|------|
| id | str | 物资标识 |
| x | float | X坐标 |
| y | float | Y坐标 |
| label | str | 标签 |
| status | str | 状态：available/salvaged |
| salvageProgress | float | 打捞进度（0~salvageTime） |

```python
items = client.get_salvage_items()
```

#### clear_salvage_items()

清除所有打捞物资。

| 项目 | 说明 |
|------|------|
| 请求 | `DELETE /api/salvage/clear` |
| 参数 | 无 |
| 返回 | `bool` - 是否成功 |

```python
client.clear_salvage_items()
```

#### set_salvage_distance(distance) / get_salvage_distance()

设置/获取打捞距离。

| 项目 | 说明 |
|------|------|
| 请求 | `POST/GET /api/salvage/distance` |
| 参数 | `distance: float` - 距离（米） |
| 返回 | set: `bool` / get: `float` |

```python
client.set_salvage_distance(25)
d = client.get_salvage_distance()
```

#### set_salvage_time(time_val) / get_salvage_time()

设置/获取打捞所需时间。

| 项目 | 说明 |
|------|------|
| 请求 | `POST/GET /api/salvage/time` |
| 参数 | `time_val: float` - 时间（秒） |
| 返回 | set: `bool` / get: `float` |

```python
client.set_salvage_time(20)
t = client.get_salvage_time()
```

---

### 3.13 状态查询

#### get_full_status()

获取完整态势数据。

| 项目 | 说明 |
|------|------|
| 请求 | `GET /api/status` |
| 参数 | 无 |
| 返回 | `Dict | None` - 完整态势 |

```python
status = client.get_full_status()
```

#### get_all_usvs()

获取所有USV状态。

| 项目 | 说明 |
|------|------|
| 请求 | `GET /api/usvs` |
| 参数 | 无 |
| 返回 | `List[Dict] | None` - USV列表 |

```python
usvs = client.get_all_usvs()
```

#### get_all_uavs()

获取所有UAV状态。

| 项目 | 说明 |
|------|------|
| 请求 | `GET /api/uavs` |
| 参数 | 无 |
| 返回 | `List[Dict] | None` - UAV列表 |

```python
uavs = client.get_all_uavs()
```

#### get_statistics()

获取统计报告。

| 项目 | 说明 |
|------|------|
| 请求 | `GET /api/statistics` |
| 参数 | 无 |
| 返回 | `Dict | None` - 统计数据 |

**返回字段**：

| 字段 | 类型 | 说明 |
|------|------|------|
| simTime | float | 仿真时间（秒） |
| explorationPercent | float | 探测率（%） |
| rescue.total | int | 救援目标总数 |
| rescue.rescued | int | 已救援数 |
| rescue.expired | int | 已超时数 |
| rescue.rescueRate | float | 救援率（%） |
| rescue.targets | List | 各目标详情（含discoveredTime/waitTime/rescueTime/rescuedBy） |
| salvage.total | int | 打捞物资总数 |
| salvage.salvaged | int | 已打捞数 |
| salvage.salvageRate | float | 打捞率（%） |
| salvage.items | List | 各物资详情（含discoveredTime/salvageTime/salvageWaitTime/salvagedBy） |
| usvStats | List | 各USV统计（总距离/救援次数/打捞次数/平均速度） |
| uavStats | List | 各UAV统计（总距离/平均速度） |

```python
stats = client.get_statistics()
```

---

### 3.14 数据导出

#### export_status(filename)

导出态势数据到JSON文件。

| 项目 | 说明 |
|------|------|
| 参数 | `filename: str` - 文件名（可选，默认自动生成） |
| 返回 | 无（写入文件） |

```python
client.export_status()
client.export_status("output.json")
```

---

### 3.15 场景文件加载

#### load_scenario_from_file(config_path)

从JSON文件加载场景配置。

| 项目 | 说明 |
|------|------|
| 参数 | `config_path: str` - 配置文件路径 |
| 返回 | `bool` - 是否成功 |

```python
client.load_scenario_from_file("scenarios/default.json")
```

---

### 3.16 交互式功能

#### interactive_init_scenario()

交互式输入场景参数并初始化。在命令行中逐步引导用户输入边界范围、仿真速度、USV参数和航路点。

#### display_status()

在终端中格式化显示当前态势信息，包括USV/UAV列表、位置、航速、载机状态等。

#### monitor_mode(interval)

进入实时监控模式，定时刷新显示态势。

| 项目 | 说明 |
|------|------|
| 参数 | `interval: float` - 刷新间隔（秒，默认2.0） |
| 返回 | 无（按Ctrl+C退出） |

```python
client.monitor_mode(interval=1.0)
```

---

## 4. 典型使用流程

### 4.1 基本仿真流程

```python
from client import SimulationClient

client = SimulationClient()

client.quick_init({
    "usvCount": 3,
    "rescueCount": 3,
    "salvageCount": 2,
    "fogEnabled": True
})

client.start_all_rescue_timers()
client.start_simulation()

import time
time.sleep(30)

stats = client.get_statistics()
print(f"探测率: {stats['explorationPercent']}%")
print(f"救援率: {stats['rescue']['rescueRate']}%")

client.end_simulation()
```

### 4.2 航路点导航

```python
client = SimulationClient()
client.quick_init({"usvCount": 2, "fogEnabled": False})
client.start_simulation()

client.set_usv_waypoints("USV-1", [
    {"x": 100, "y": 100, "speed": 8},
    {"x": 200, "y": 0, "speed": 10},
    {"x": 0, "y": -100}
])
```

### 4.3 无人机起降

```python
client = SimulationClient()
client.quick_init({"usvCount": 2, "maxDrones": 2})
client.start_simulation()

uav_id = client.launch_uav("USV-1")

if uav_id:
    client.set_uav_waypoints(uav_id, [
        {"x": 100, "y": 100, "altitude": 80},
        {"x": -100, "y": 100, "altitude": 100}
    ])

    client.land_uav(uav_id, "USV-2")
```

### 4.4 救援打捞任务

```python
client = SimulationClient()
client.quick_init({"usvCount": 3, "rescueCount": 3, "salvageCount": 2})
client.start_all_rescue_timers()
client.start_simulation()

client.set_rescue_distance(25)
client.set_salvage_time(20)

client.control_usv("USV-1", speed=10, heading=45)

stats = client.get_statistics()
for target in stats["rescue"]["targets"]:
    print(f"{target['label']}: {target['status']}, 发现时间: {target.get('discoveredTime')}")
```

---

## 5. 救援/打捞状态流转

### 救援目标状态

```
waiting ──(startRescueTimer)──> timing ──(rescueProgress >= rescueTime)──> rescued
   │                              │
   │                              └──(elapsed >= waitTime)──> expired
   │
   └──(USV探测范围内)──> discovered = true
```

### 打捞物资状态

```
available ──(salvageProgress >= salvageTime)──> salvaged
   │
   └──(USV/UAV探测范围内)──> discovered = true
```

---

## 6. 错误处理

所有接口在通信失败时返回安全默认值：
- `bool` 返回类型 → 返回 `False`
- `Dict` 返回类型 → 返回 `None`
- `List` 返回类型 → 返回 `None`
- `float` 返回类型 → 返回默认值（如救援距离返回20）

常见错误原因：
- 后端服务未启动 → `ConnectionError`
- USV/UAV不存在 → `success: false`
- UAV未飞行时控制 → `success: false`
- USV无可用无人机 → `success: false`
