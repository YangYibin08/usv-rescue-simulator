# 无人艇群仿真系统 - 程序说明文档

## 1. 系统概述

无人艇群仿真系统是一款专业的海上无人艇（USV）与无人机（UAV）协同仿真与可视化软件。系统支持多无人艇编队控制、无人机起降作业、海域迷雾探索、人员救援与物资打捞等任务仿真，提供2D Canvas实时渲染界面和完整的Python API控制接口。

### 核心特性

- **多平台协同仿真**：USV（无人艇）与UAV（无人机）协同作业，支持航路点自动导航
- **迷雾探索系统**：基于WebGL的实时迷雾渲染，USV/UAV探测范围动态揭示海域
- **救援打捞任务**：人员救援（含等待时限）与物资打捞，距离+时间进度累积机制
- **实时统计报告**：探测率、救援率、打捞率，含发现时间与等待时间
- **Python API**：完整的HTTP REST接口，支持交互式客户端和编程式SDK
- **可配置端口**：通过config.json配置后端服务端口

---

## 2. 系统架构

```
┌─────────────────────────────────────────────────────────┐
│                    Electron 主进程 (main.js)              │
│  ┌────────────┐  ┌──────────────┐  ┌─────────────────┐  │
│  │ 窗口管理    │  │ 菜单系统     │  │ 配置加载        │  │
│  │ BrowserWindow│  │ 文件/视图/帮助│  │ config.json读取 │  │
│  └────────────┘  └──────────────┘  └─────────────────┘  │
│         │                │                   │            │
│         ▼                ▼                   ▼            │
│  ┌──────────────────────────────────────────────────────┐ │
│  │              IPC 通信层 (preload.js)                  │ │
│  │  showSaveDialog | saveData | getServerConfig         │ │
│  └──────────────────────────────────────────────────────┘ │
└─────────────────────────┬───────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────┐
│               渲染进程 (index.html)                      │
│  ┌─────────────────────────────────────────────────────┐│
│  │              app2d.js - 核心应用逻辑                  ││
│  │  ┌───────────┐ ┌──────────┐ ┌────────────────────┐ ││
│  │  │ SimulationAPI│ │ 物理引擎  │ │ 渲染引擎          │ ││
│  │  │ 72个接口方法 │ │ USV/UAV  │ │ Canvas 2D绘制     │ ││
│  │  └───────────┘ └──────────┘ └────────────────────┘ ││
│  └─────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────┐│
│  │           fog-webgl.js - WebGL迷雾渲染               ││
│  │  Ping-Pong双缓冲FBO | 探测圆绘制 | 探测率计算       ││
│  └─────────────────────────────────────────────────────┘│
└─────────────────────────┬───────────────────────────────┘
                          │ HTTP REST API
                          ▼
┌─────────────────────────────────────────────────────────┐
│            Python后端 (server.py)                        │
│  FastAPI + Uvicorn | 74个API端点 | WebSocket推送        │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌───────────┐ │
│  │ 命令队列  │ │ 数据队列  │ │ 场景管理  │ │ 配置管理  │ │
│  └──────────┘ └──────────┘ └──────────┘ └───────────┘ │
└─────────────────────────┬───────────────────────────────┘
                          │
              ┌───────────┴───────────┐
              ▼                       ▼
┌──────────────────────┐ ┌──────────────────────────┐
│ client.py            │ │ env_client.py             │
│ 交互式控制台客户端    │ │ 编程式SDK/强化学习环境接口 │
└──────────────────────┘ └──────────────────────────┘
```

---

## 3. 模块说明

### 3.1 main.js - Electron主进程

| 功能 | 说明 |
|------|------|
| 窗口创建 | 创建1400×900的BrowserWindow，加载index.html |
| 配置加载 | `loadConfig()`按CWD→exe目录→__dirname顺序查找config.json |
| IPC通信 | `get-server-config`向前端暴露配置，`show-save-dialog`/`save-file`处理文件保存 |
| 菜单系统 | 文件菜单（导出数据、重置仿真）、视图菜单（缩放、全屏、开发者工具）、帮助菜单 |

### 3.2 preload.js - 预加载脚本

通过`contextBridge`向渲染进程暴露`electronAPI`对象：

| 方法 | 说明 |
|------|------|
| `showSaveDialog(defaultPath)` | 弹出保存文件对话框 |
| `onSaveData(callback)` | 监听保存路径回调 |
| `onExportData(callback)` | 监听导出数据事件 |
| `onResetSimulation(callback)` | 监听重置仿真事件 |
| `saveData(data, filePath)` | 保存数据到文件 |
| `getServerConfig()` | 同步获取服务端配置 |

### 3.3 app2d.js - 核心应用逻辑

系统最大的模块，包含仿真引擎、渲染引擎和API接口。

#### 3.3.1 SimulationAPI（全局态势数据API）

暴露为`window.SimulationAPI`，提供72个方法供前端和后端调用，按功能分组：

| 分组 | 方法数 | 主要功能 |
|------|--------|---------|
| 仿真控制 | 7 | start/pause/resume/reset/end/getSimTime/setSimulationSpeed |
| 场景初始化 | 2 | initializeScenario/quickInit |
| 配置管理 | 2 | getConfig/setConfig |
| 边界管理 | 2 | getBoundaryPoints/setBoundaryPoints |
| 迷雾控制 | 6 | setFogEnabled/getFogEnabled/clearFog/setFogDetectionRadius/getExploredArea/isPointExplored |
| 摄像头控制 | 3 | setCamera/getCamera/lookAt |
| USV管理 | 3 | addUSV/removeUSV/getUSVList |
| 平台控制 | 7 | controlUSV/controlUSVRad/controlUAV/controlUAVRad/stopUSV/stopAllUSVs |
| 状态查询 | 3 | getFullStatus/getUSVStatus/getUAVStatus |
| 无人机操作 | 2 | launchUAVFromUSV/landUAV |
| 航点管理 | 4 | setUSVWaypoints/setUAVWaypoints/clearUSVWaypoints/clearUAVWaypoints |
| 辅助工具 | 9 | addGuideLine/Box/Point/removeGuideElement/clearGuide*/toggleGuideDisplay/getGuideElements/loadGuideElements |
| 救援管理 | 10 | addRescueTarget/Targets/removeRescueTarget/startRescueTimer/startAllRescueTimers/rescueTarget/getRescueTargets/Target/clearRescueTargets |
| 打捞管理 | 8 | addSalvageItem/Items/removeSalvageItem/salvageItem/getSalvageItems/Item/clearSalvageItems |
| 救援/打捞参数 | 8 | set/getRescueDistance/Time、set/getSalvageDistance/Time |
| 统计与导出 | 3 | endSimulation/getStatistics/exportScenario |

#### 3.3.2 物理引擎

**USV物理模型**：
- 舵角控制转向，舵角变化速率受`rudderSpeed`限制
- 转弯半径由当前速度线性插值：`radius = minTurnRadius + (maxTurnRadius - minTurnRadius) * (speed / usvMaxSpeed)`
- 速度受加速度/减速度/阻力系数/惯性影响
- 航路点自动导航：到达航点（距离<5m）后自动切换下一航点

**UAV物理模型**：
- 高度控制：起飞/降落时高度渐变
- 速度和航向直接控制
- 着陆逻辑：进入着陆状态后向目标USV飞行，高度降至3.5m以下完成着陆

**救援机制**：
- USV进入救援距离（默认20m）内开始累积救援进度
- 累积时间达到救援时间（默认10s）完成救援
- 离开距离范围进度暂停

**打捞机制**：
- 与救援类似，USV进入打捞距离（默认20m）内累积打捞进度
- 累积时间达到打捞时间（默认30s）完成打捞

**发现机制**：
- USV/UAV探测范围内的救援目标/打捞物资自动标记为已发现
- 已发现目标永久可见（`discovered`标志）
- 记录发现时间`discoveredTime`

#### 3.3.3 渲染引擎

基于Canvas 2D的实时渲染，Y轴翻转坐标系（Y轴正方向朝上）：

| 渲染层 | 内容 |
|--------|------|
| 海域背景 | 渐变蓝色海面 + 网格线 |
| 边界区域 | 四边形边界线 |
| 辅助标注 | 引导线/框/点 |
| 迷雾层 | WebGL渲染的半透明迷雾覆盖 |
| 救援目标 | 红色/绿色/灰色圆点（按状态） |
| 打捞物资 | 橙色/绿色/灰色方块（按状态） |
| 无人艇 | 船形图标 + 航向线 + 探测范围 |
| 无人机 | 三角形图标 + 高度指示 |
| 航路点 | 连线圆点序列 |
| UI面板 | 控制面板/数据面板/状态栏 |

### 3.4 fog-webgl.js - WebGL迷雾渲染

| 功能 | 说明 |
|------|------|
| 双缓冲FBO | Ping-Pong技术：fogFBO_A和fogFBO_B交替读写 |
| 探测圆绘制 | EXPLORE着色器：在探测位置绘制圆形已探索区域 |
| 迷雾显示 | DISPLAY着色器：将FBO纹理渲染为半透明迷雾覆盖层 |
| 边界裁剪 | 叉积法判断像素是否在四边形边界内 |
| 探测率计算 | 读取FBO纹理R通道，统计边界内已探索像素占比 |

**着色器数据流**：
```
EXPLORE_FS: 输入explored值 → 输出 vec4(max(explored, current), 0, 0, 1.0)
DISPLAY_FS: 读取R通道 → explored > 0.5 则透明，否则显示迷雾色
```

### 3.5 server.py - Python后端API

基于FastAPI的HTTP REST服务，提供74个API端点：

| 模块 | 端点数 | 路径前缀 |
|------|--------|---------|
| 仿真控制 | 7 | /api/simulation/ |
| 场景管理 | 2 | /api/scenario/ |
| 配置管理 | 2 | /api/config |
| 边界管理 | 2 | /api/boundary |
| 迷雾控制 | 4 | /api/fog/ |
| 摄像头控制 | 3 | /api/camera/ |
| USV管理 | 7 | /api/usv/ |
| UAV管理 | 7 | /api/uav/ |
| 救援管理 | 10 | /api/rescue/ |
| 打捞管理 | 9 | /api/salvage/ |
| 辅助工具 | 6 | /api/guide/ |
| 数据接口 | 4 | /api/status, /api/statistics, /api/commands, /api/update |
| WebSocket | 1 | /ws |

**工作原理**：前端通过`/api/update` POST推送态势数据，Python客户端通过其他端点发送控制命令，命令存入队列由前端轮询执行。

### 3.6 client.py - 交互式Python客户端

提供命令行交互界面，包含13个菜单选项，封装了所有API调用。详见接口文档。

### 3.7 env_client.py - 编程式Python SDK

面向编程调用的SDK接口，适用于强化学习环境集成或自动化脚本。与client.py的区别：

| 特性 | client.py | env_client.py |
|------|-----------|---------------|
| 定位 | 交互式控制台 | 编程式SDK |
| 使用方式 | 命令行菜单交互 | 代码调用 |
| 输出 | 彩色终端输出 | 返回值/异常 |
| 适用场景 | 人工操作调试 | 自动化/RL训练 |

### 3.8 config.json - 配置文件

```json
{
    "server": {
        "host": "0.0.0.0",
        "port": 8000
    },
    "client": {
        "base_url": "http://localhost:8000"
    }
}
```

**查找优先级**：
1. 当前工作目录（CWD）
2. exe同级目录 / 脚本上级目录
3. 脚本同目录

---

## 4. 核心流程

### 4.1 系统启动流程

```
1. Electron启动 (main.js)
   ├── loadConfig() 读取config.json
   ├── createWindow() 创建主窗口
   └── 加载 index.html

2. 前端初始化 (index.html → app2d.js)
   ├── 初始化Canvas 2D上下文
   ├── 初始化WebGL迷雾渲染器 (fog-webgl.js)
   ├── 绑定UI事件
   └── 进入渲染循环等待

3. Python后端启动 (server.py)
   ├── 读取config.json配置端口
   ├── 启动FastAPI + Uvicorn
   └── 监听HTTP请求
```

### 4.2 仿真运行流程

```
1. 场景初始化
   ├── initializeScenario(config) 或 quickInit(options)
   ├── 创建USV/UAV实体
   ├── 放置救援目标/打捞物资
   ├── 初始化迷雾FBO
   └── 设置边界和探测参数

2. 仿真循环 (requestAnimationFrame)
   ├── 计算时间步长 dt = (now - lastTime) * simulationSpeed
   ├── 更新USV物理状态（舵角→航向→位置）
   ├── 更新UAV物理状态（高度→航向→位置）
   ├── 检测发现（USV/UAV探测范围内的目标标记discovered）
   ├── 更新救援进度（距离内累积时间）
   ├── 更新打捞进度（距离内累积时间）
   ├── 更新迷雾FBO（绘制探测圆）
   ├── 计算探测率
   └── 渲染画面

3. 仿真结束
   ├── endSimulation() 停止循环
   └── getStatistics() 生成统计报告
```

### 4.3 Python控制流程

```
Python客户端                     server.py                     前端(app2d.js)
    │                               │                              │
    │──POST /api/usv/control───────>│                              │
    │                               │──command_queue.add()─────────>│
    │                               │                              │──执行控制命令
    │                               │                              │
    │<──GET /api/status─────────────│<──POST /api/update───────────│
    │                               │     (前端推送态势数据)        │
    │                               │                              │
```

### 4.4 救援任务流程

```
1. 添加救援目标 → status: 'waiting'
2. 启动计时器 → status: 'timing', elapsed开始累积
3. USV探测范围内 → discovered = true, 记录discoveredTime
4. USV进入救援距离 → rescueProgress开始累积
5. rescueProgress >= rescueTime → status: 'rescued', 记录rescuedBy
6. elapsed >= waitTime → status: 'expired'（超时未救）
```

---

## 5. 坐标系与单位

| 项目 | 说明 |
|------|------|
| 坐标系 | Canvas 2D Y轴翻转，Y正方向朝上 |
| 位置单位 | 米（m） |
| 速度单位 | 米/秒（m/s） |
| 航向（度） | 0°=北（Y轴正方向），顺时针增加，90°=东 |
| 航向（弧度） | 内部使用，0=东（X轴正方向），逆时针 |
| 角度转换 | headingDeg = (90 - headingRad * 180/π + 360) % 360 |
| 时间单位 | 秒（s） |
| 距离单位 | 米（m） |

---

## 6. 文件清单

| 文件 | 类型 | 说明 |
|------|------|------|
| main.js | JavaScript | Electron主进程 |
| preload.js | JavaScript | Electron预加载脚本 |
| index.html | HTML | 主界面（引用app2d.js + fog-webgl.js） |
| app2d.js | JavaScript | 核心应用逻辑、物理引擎、渲染引擎、SimulationAPI |
| fog-webgl.js | JavaScript | WebGL迷雾渲染器 |
| config.json | JSON | 端口配置文件 |
| package.json | JSON | 项目定义与打包配置 |
| server.py | Python | FastAPI后端服务 |
| client.py | Python | 交互式Python客户端 |
| env_client.py | Python | 编程式Python SDK |
| requirements.txt | Text | Python依赖列表 |
| scenarios/default.json | JSON | 默认场景配置 |
| scenarios/example_4usv.json | JSON | 4艇示例场景 |
