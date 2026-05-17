#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
无人艇群仿真系统 - 环境客户端类
提供完整的仿真环境控制接口
"""

import requests
import json
import time
import os
from typing import Dict, Any, Optional, List
from dataclasses import dataclass
from enum import Enum


class PlatformType(Enum):
    USV = "usv"
    UAV = "uav"


class PlatformStatus(Enum):
    ACTIVE = "ACTIVE"
    FLYING = "FLYING"
    DOCKED = "DOCKED"
    IDLE = "IDLE"


@dataclass
class Position:
    x: float
    y: float
    
    def to_dict(self) -> Dict[str, float]:
        return {"x": self.x, "y": self.y}
    
    @classmethod
    def from_dict(cls, data: Dict) -> 'Position':
        return cls(x=data.get('x', 0), y=data.get('y', 0))


@dataclass
class Velocity:
    x: float
    y: float
    
    def to_dict(self) -> Dict[str, float]:
        return {"x": self.x, "y": self.y}
    
    @classmethod
    def from_dict(cls, data: Dict) -> 'Velocity':
        return cls(x=data.get('x', 0), y=data.get('y', 0))


@dataclass
class USVState:
    id: str
    position: Position
    velocity: Velocity
    heading: float
    angular_velocity: float
    speed: float
    target_speed: float
    target_heading: float
    rudder_angle: float
    drone_count: int
    max_drones: int
    status: str
    
    @classmethod
    def from_dict(cls, data: Dict) -> 'USVState':
        return cls(
            id=data.get('id', ''),
            position=Position.from_dict(data.get('position', {})),
            velocity=Velocity.from_dict(data.get('velocity', {})),
            heading=data.get('heading', 0),
            angular_velocity=data.get('angularVelocity', 0),
            speed=data.get('speed', 0),
            target_speed=data.get('targetSpeed', 0),
            target_heading=data.get('targetHeading', 0),
            rudder_angle=data.get('rudderAngle', 0),
            drone_count=data.get('droneCount', 0),
            max_drones=data.get('maxDrones', 2),
            status=data.get('status', 'ACTIVE')
        )


@dataclass
class UAVState:
    id: str
    usv_id: Optional[str]
    position: Position
    velocity: Velocity
    heading: float
    speed: float
    target_speed: float
    target_heading: float
    altitude: float
    target_altitude: float
    is_flying: bool
    is_landing: bool
    status: str
    
    @classmethod
    def from_dict(cls, data: Dict) -> 'UAVState':
        return cls(
            id=data.get('id', ''),
            usv_id=data.get('usvId'),
            position=Position.from_dict(data.get('position', {})),
            velocity=Velocity.from_dict(data.get('velocity', {})),
            heading=data.get('heading', 0),
            speed=data.get('speed', 0),
            target_speed=data.get('targetSpeed', 0),
            target_heading=data.get('targetHeading', 0),
            altitude=data.get('altitude', 3),
            target_altitude=data.get('targetAltitude', 50),
            is_flying=data.get('isFlying', False),
            is_landing=data.get('isLanding', False),
            status=data.get('status', 'DOCKED')
        )


@dataclass
class SimulationStatistics:
    usv_count: int
    uav_count: int
    flying_uav_count: int
    docked_uav_count: int
    
    @classmethod
    def from_dict(cls, data: Dict) -> 'SimulationStatistics':
        return cls(
            usv_count=data.get('usvCount', 0),
            uav_count=data.get('uavCount', 0),
            flying_uav_count=data.get('flyingUAVCount', 0),
            docked_uav_count=data.get('dockedUAVCount', 0)
        )


@dataclass
class SimulationState:
    timestamp: int
    sim_time: float
    statistics: SimulationStatistics
    usvs: List[USVState]
    uavs: List[UAVState]
    
    @classmethod
    def from_dict(cls, data: Dict) -> 'SimulationState':
        return cls(
            timestamp=data.get('timestamp', 0),
            sim_time=data.get('simTime', 0),
            statistics=SimulationStatistics.from_dict(data.get('statistics', {})),
            usvs=[USVState.from_dict(u) for u in data.get('usvs', [])],
            uavs=[UAVState.from_dict(u) for u in data.get('uavs', [])]
        )


class EnvClient:
    """
    无人艇群仿真环境客户端
    
    提供完整的仿真环境控制接口：
    - 初始化仿真环境
    - 获取态势状态
    - 控制平台运动
    - 增删平台
    
    使用示例：
        client = EnvClient()
        client.initialize(config_file='scenarios/default.json')
        state = client.get_state()
        client.control_usv('USV-1', speed=10, heading=1.57)
        client.add_usv('USV-4', x=100, y=100)
        client.remove_usv('USV-4')
    """
    
    def __init__(self, base_url: Optional[str] = None):
        """
        初始化客户端
        
        Args:
            base_url: 后端服务地址
        """
        if base_url is None:
            base_url = self._load_config_url()
        self.base_url = base_url
        self._connected = False
        self._config = None
        self._state = None

    @staticmethod
    def _load_config_url() -> str:
        script_dir = os.path.dirname(os.path.abspath(__file__))
        search_paths = [
            os.path.join(os.getcwd(), "config.json"),
            os.path.join(script_dir, "..", "config.json"),
            os.path.join(script_dir, "config.json"),
        ]
        for config_path in search_paths:
            if os.path.exists(config_path):
                try:
                    with open(config_path, 'r', encoding='utf-8') as f:
                        cfg = json.load(f)
                    return cfg.get("client", {}).get("base_url", "http://localhost:8000")
                except Exception:
                    pass
        return "http://localhost:8000"
        
    def connect(self, timeout: float = 5.0) -> bool:
        """
        连接到仿真后端
        
        Args:
            timeout: 连接超时时间（秒）
            
        Returns:
            bool: 连接是否成功
        """
        try:
            response = requests.get(f"{self.base_url}/", timeout=timeout)
            self._connected = response.status_code == 200
            return self._connected
        except:
            self._connected = False
            return False
    
    def is_connected(self) -> bool:
        """
        检查是否已连接
        
        Returns:
            bool: 连接状态
        """
        return self._connected
    
    def initialize(self, config: Optional[Dict] = None, config_file: Optional[str] = None) -> bool:
        """
        初始化仿真环境
        
        Args:
            config: 配置字典
            config_file: 配置文件路径
            
        Returns:
            bool: 初始化是否成功
        """
        if not self._connected:
            if not self.connect():
                return False
        
        if config_file:
            try:
                with open(config_file, 'r', encoding='utf-8') as f:
                    self._config = json.load(f)
            except Exception as e:
                print(f"加载配置文件失败: {e}")
                return False
        elif config:
            self._config = config
        else:
            return False
        
        try:
            response = requests.post(
                f"{self.base_url}/api/config",
                json=self._config,
                timeout=5
            )
            return response.status_code == 200
        except:
            return False
    
    def reset(self, config: Optional[Dict] = None) -> bool:
        """
        重置仿真环境
        
        Args:
            config: 新配置（可选）
            
        Returns:
            bool: 重置是否成功
        """
        if config:
            self._config = config
        elif self._config is None:
            return False
        
        return self.initialize(config=self._config)
    
    def get_state(self) -> Optional[SimulationState]:
        """
        获取完整态势状态
        
        Returns:
            SimulationState: 态势状态对象
        """
        if not self._connected:
            return None
        
        try:
            response = requests.get(f"{self.base_url}/api/status", timeout=5)
            if response.status_code == 200:
                data = response.json()
                self._state = SimulationState.from_dict(data)
                return self._state
        except:
            pass
        return None
    
    def get_usv(self, usv_id: str) -> Optional[USVState]:
        """
        获取指定USV状态
        
        Args:
            usv_id: USV ID
            
        Returns:
            USVState: USV状态对象
        """
        if not self._connected:
            return None
        
        try:
            response = requests.get(f"{self.base_url}/api/usv/{usv_id}", timeout=5)
            if response.status_code == 200:
                return USVState.from_dict(response.json())
        except:
            pass
        return None
    
    def get_uav(self, uav_id: str) -> Optional[UAVState]:
        """
        获取指定UAV状态
        
        Args:
            uav_id: UAV ID
            
        Returns:
            UAVState: UAV状态对象
        """
        if not self._connected:
            return None
        
        try:
            response = requests.get(f"{self.base_url}/api/uav/{uav_id}", timeout=5)
            if response.status_code == 200:
                return UAVState.from_dict(response.json())
        except:
            pass
        return None
    
    def get_all_usvs(self) -> List[USVState]:
        """
        获取所有USV列表
        
        Returns:
            List[USVState]: USV状态列表
        """
        if not self._connected:
            return []
        
        try:
            response = requests.get(f"{self.base_url}/api/usvs", timeout=5)
            if response.status_code == 200:
                data = response.json()
                return [USVState.from_dict(u) for u in data.get('usvs', [])]
        except:
            pass
        return []
    
    def get_all_uavs(self) -> List[UAVState]:
        """
        获取所有UAV列表
        
        Returns:
            List[UAVState]: UAV状态列表
        """
        if not self._connected:
            return []
        
        try:
            response = requests.get(f"{self.base_url}/api/uavs", timeout=5)
            if response.status_code == 200:
                data = response.json()
                return [UAVState.from_dict(u) for u in data.get('uavs', [])]
        except:
            pass
        return []
    
    def get_statistics(self) -> Optional[SimulationStatistics]:
        """
        获取统计信息
        
        Returns:
            SimulationStatistics: 统计信息对象
        """
        if not self._connected:
            return None
        
        try:
            response = requests.get(f"{self.base_url}/api/statistics", timeout=5)
            if response.status_code == 200:
                return SimulationStatistics.from_dict(response.json())
        except:
            pass
        return None
    
    def control_usv(self, usv_id: str, speed: Optional[float] = None, 
                   heading: Optional[float] = None) -> bool:
        """
        控制USV运动
        
        Args:
            usv_id: USV ID
            speed: 目标航速 (m/s)
            heading: 目标航向 (弧度)
            
        Returns:
            bool: 控制是否成功
        """
        if not self._connected:
            return False
        
        control_data = {"id": usv_id}
        if speed is not None:
            control_data["speed"] = speed
        if heading is not None:
            control_data["heading"] = heading
        
        try:
            response = requests.post(
                f"{self.base_url}/api/usv/control",
                json=control_data,
                timeout=5
            )
            return response.status_code == 200
        except:
            return False
    
    def control_usv_deg(self, usv_id: str, speed: Optional[float] = None,
                       heading_deg: Optional[float] = None) -> bool:
        """
        控制USV运动（航向使用角度）
        
        Args:
            usv_id: USV ID
            speed: 目标航速 (m/s)
            heading_deg: 目标航向 (度)
            
        Returns:
            bool: 控制是否成功
        """
        heading_rad = heading_deg * 3.14159265 / 180 if heading_deg is not None else None
        return self.control_usv(usv_id, speed, heading_rad)
    
    def control_uav(self, uav_id: str, speed: Optional[float] = None,
                   heading: Optional[float] = None, altitude: Optional[float] = None) -> bool:
        """
        控制UAV运动
        
        Args:
            uav_id: UAV ID
            speed: 目标航速 (m/s)
            heading: 目标航向 (弧度)
            altitude: 目标高度 (m)
            
        Returns:
            bool: 控制是否成功
        """
        if not self._connected:
            return False
        
        control_data = {"id": uav_id}
        if speed is not None:
            control_data["speed"] = speed
        if heading is not None:
            control_data["heading"] = heading
        if altitude is not None:
            control_data["altitude"] = altitude
        
        try:
            response = requests.post(
                f"{self.base_url}/api/uav/control",
                json=control_data,
                timeout=5
            )
            return response.status_code == 200
        except:
            return False
    
    def control_uav_deg(self, uav_id: str, speed: Optional[float] = None,
                       heading_deg: Optional[float] = None, altitude: Optional[float] = None) -> bool:
        """
        控制UAV运动（航向使用角度）
        
        Args:
            uav_id: UAV ID
            speed: 目标航速 (m/s)
            heading_deg: 目标航向 (度)
            altitude: 目标高度 (m)
            
        Returns:
            bool: 控制是否成功
        """
        heading_rad = heading_deg * 3.14159265 / 180 if heading_deg is not None else None
        return self.control_uav(uav_id, speed, heading_rad, altitude)
    
    def launch_uav(self, usv_id: str) -> Optional[str]:
        """
        从USV发射UAV
        
        Args:
            usv_id: USV ID
            
        Returns:
            Optional[str]: 成功返回无人机ID，失败返回None
        """
        if not self._connected:
            return None
        
        try:
            response = requests.post(
                f"{self.base_url}/api/uav/launch/{usv_id}",
                timeout=5
            )
            if response.status_code == 200:
                result = response.json()
                if result.get('success'):
                    return result.get('uavId')
            return None
        except:
            return None
    
    def land_uav(self, uav_id: str, target_usv_id: Optional[str] = None) -> bool:
        """
        让UAV降落
        
        Args:
            uav_id: UAV ID
            target_usv_id: 目标USV ID（可选，不指定则自动选择最近的）
            
        Returns:
            bool: 降落命令是否成功发送
        """
        if not self._connected:
            return False
        
        try:
            url = f"{self.base_url}/api/uav/land/{uav_id}"
            if target_usv_id:
                url += f"?target_usv_id={target_usv_id}"
            response = requests.post(url, timeout=5)
            return response.status_code == 200
        except:
            return False
    
    def add_usv(self, usv_id: str, x: float = 0, y: float = 0,
               heading: float = 0, speed: float = 0, drones: int = 2) -> bool:
        """
        添加新的USV
        
        Args:
            usv_id: USV ID
            x: X坐标
            y: Y坐标
            heading: 航向 (弧度)
            speed: 航速 (m/s)
            drones: 载机数量
            
        Returns:
            bool: 添加是否成功
        """
        if not self._connected or self._config is None:
            return False
        
        new_usv = {
            "id": usv_id,
            "position": {"x": x, "y": y},
            "heading": heading,
            "speed": speed,
            "targetSpeed": speed,
            "targetHeading": heading,
            "drones": drones
        }
        
        self._config['usvs'].append(new_usv)
        
        return self.initialize(config=self._config)
    
    def remove_usv(self, usv_id: str) -> bool:
        """
        删除USV
        
        Args:
            usv_id: USV ID
            
        Returns:
            bool: 删除是否成功
        """
        if not self._connected or self._config is None:
            return False
        
        original_count = len(self._config['usvs'])
        self._config['usvs'] = [u for u in self._config['usvs'] if u['id'] != usv_id]
        
        if len(self._config['usvs']) < original_count:
            self._config['uavs'] = [u for u in self._config.get('uavs', []) 
                                   if u.get('usvId') != usv_id]
            return self.initialize(config=self._config)
        
        return False
    
    def add_uav(self, uav_id: str, usv_id: Optional[str] = None,
               is_flying: bool = False, x: float = 0, y: float = 0,
               heading: float = 0, altitude: float = 50) -> bool:
        """
        添加新的UAV
        
        Args:
            uav_id: UAV ID
            usv_id: 所属USV ID（待命状态）
            is_flying: 是否飞行中
            x: X坐标（飞行状态）
            y: Y坐标（飞行状态）
            heading: 航向 (弧度)
            altitude: 高度 (m)
            
        Returns:
            bool: 添加是否成功
        """
        if not self._connected or self._config is None:
            return False
        
        new_uav = {
            "id": uav_id,
            "usvId": usv_id,
            "position": {"x": x, "y": y},
            "heading": heading,
            "speed": 0,
            "targetSpeed": 0,
            "targetHeading": heading,
            "altitude": altitude,
            "targetAltitude": altitude,
            "isFlying": is_flying,
            "isLanding": False
        }
        
        if 'uavs' not in self._config:
            self._config['uavs'] = []
        self._config['uavs'].append(new_uav)
        
        return self.initialize(config=self._config)
    
    def remove_uav(self, uav_id: str) -> bool:
        """
        删除UAV
        
        Args:
            uav_id: UAV ID
            
        Returns:
            bool: 删除是否成功
        """
        if not self._connected or self._config is None:
            return False
        
        original_count = len(self._config.get('uavs', []))
        self._config['uavs'] = [u for u in self._config.get('uavs', []) if u['id'] != uav_id]
        
        if len(self._config['uavs']) < original_count:
            return self.initialize(config=self._config)
        
        return False
    
    def set_simulation_speed(self, speed: float) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(
                f"{self.base_url}/api/simulation/speed",
                json={"value": speed},
                timeout=5
            )
            return response.status_code == 200
        except:
            return False

    def start_simulation(self) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(f"{self.base_url}/api/simulation/start", json={}, timeout=5)
            return response.status_code == 200
        except:
            return False

    def pause_simulation(self) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(f"{self.base_url}/api/simulation/pause", json={}, timeout=5)
            return response.status_code == 200
        except:
            return False

    def resume_simulation(self) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(f"{self.base_url}/api/simulation/resume", json={}, timeout=5)
            return response.status_code == 200
        except:
            return False

    def reset_simulation(self) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(f"{self.base_url}/api/simulation/reset", json={}, timeout=5)
            return response.status_code == 200
        except:
            return False

    def end_simulation(self) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(f"{self.base_url}/api/simulation/end", json={}, timeout=5)
            return response.status_code == 200
        except:
            return False

    def get_sim_time(self) -> float:
        if not self._connected:
            return 0
        try:
            response = requests.get(f"{self.base_url}/api/simulation/time", timeout=5)
            return response.json().get('simTime', 0)
        except:
            return 0

    def quick_init(self, options: Optional[Dict] = None) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(
                f"{self.base_url}/api/scenario/quick-init",
                json=options or {},
                timeout=5
            )
            return response.status_code == 200
        except:
            return False

    def set_boundary_points(self, points: List[Dict]) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(
                f"{self.base_url}/api/boundary",
                json={"points": points},
                timeout=5
            )
            return response.status_code == 200
        except:
            return False

    def get_boundary_points(self) -> Optional[List]:
        if not self._connected:
            return None
        try:
            response = requests.get(f"{self.base_url}/api/boundary", timeout=5)
            return response.json().get('points', [])
        except:
            return None

    def set_fog_enabled(self, enabled: bool) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(
                f"{self.base_url}/api/fog/enabled",
                json={"value": 1 if enabled else 0},
                timeout=5
            )
            return response.status_code == 200
        except:
            return False

    def clear_fog(self) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(f"{self.base_url}/api/fog/clear", json={}, timeout=5)
            return response.status_code == 200
        except:
            return False

    def add_rescue_target(self, x: float = 0, y: float = 0, wait_time: float = 7200,
                          label: Optional[str] = None) -> bool:
        if not self._connected:
            return False
        try:
            data = {"x": x, "y": y, "waitTime": wait_time}
            if label:
                data["label"] = label
            response = requests.post(f"{self.base_url}/api/rescue/add", json=data, timeout=5)
            return response.status_code == 200
        except:
            return False

    def add_rescue_targets(self, targets: List[Dict]) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(
                f"{self.base_url}/api/rescue/add-batch",
                json={"targets": targets},
                timeout=5
            )
            return response.status_code == 200
        except:
            return False

    def remove_rescue_target(self, target_id: str) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.delete(f"{self.base_url}/api/rescue/remove/{target_id}", timeout=5)
            return response.status_code == 200
        except:
            return False

    def start_rescue_timer(self, target_id: Optional[str] = None) -> bool:
        if not self._connected:
            return False
        try:
            data = {"targetId": target_id}
            response = requests.post(f"{self.base_url}/api/rescue/start-timer", json=data, timeout=5)
            return response.status_code == 200
        except:
            return False

    def start_all_rescue_timers(self) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(f"{self.base_url}/api/rescue/start-all-timers", json={}, timeout=5)
            return response.status_code == 200
        except:
            return False

    def get_rescue_targets(self) -> Optional[List]:
        if not self._connected:
            return None
        try:
            response = requests.get(f"{self.base_url}/api/rescue/list", timeout=5)
            return response.json().get('targets', [])
        except:
            return None

    def clear_rescue_targets(self) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.delete(f"{self.base_url}/api/rescue/clear", timeout=5)
            return response.status_code == 200
        except:
            return False

    def set_rescue_distance(self, distance: float) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(f"{self.base_url}/api/rescue/distance", json={"value": distance}, timeout=5)
            return response.status_code == 200
        except:
            return False

    def set_rescue_time(self, time_val: float) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(f"{self.base_url}/api/rescue/time", json={"value": time_val}, timeout=5)
            return response.status_code == 200
        except:
            return False

    def add_salvage_item(self, x: float = 0, y: float = 0, label: Optional[str] = None) -> bool:
        if not self._connected:
            return False
        try:
            data = {"x": x, "y": y}
            if label:
                data["label"] = label
            response = requests.post(f"{self.base_url}/api/salvage/add", json=data, timeout=5)
            return response.status_code == 200
        except:
            return False

    def add_salvage_items(self, items: List[Dict]) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(
                f"{self.base_url}/api/salvage/add-batch",
                json={"items": items},
                timeout=5
            )
            return response.status_code == 200
        except:
            return False

    def remove_salvage_item(self, item_id: str) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.delete(f"{self.base_url}/api/salvage/remove/{item_id}", timeout=5)
            return response.status_code == 200
        except:
            return False

    def get_salvage_items(self) -> Optional[List]:
        if not self._connected:
            return None
        try:
            response = requests.get(f"{self.base_url}/api/salvage/list", timeout=5)
            return response.json().get('items', [])
        except:
            return None

    def clear_salvage_items(self) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.delete(f"{self.base_url}/api/salvage/clear", timeout=5)
            return response.status_code == 200
        except:
            return False

    def set_salvage_distance(self, distance: float) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(f"{self.base_url}/api/salvage/distance", json={"value": distance}, timeout=5)
            return response.status_code == 200
        except:
            return False

    def set_salvage_time(self, time_val: float) -> bool:
        if not self._connected:
            return False
        try:
            response = requests.post(f"{self.base_url}/api/salvage/time", json={"value": time_val}, timeout=5)
            return response.status_code == 200
        except:
            return False
    
    def export_state(self, filename: Optional[str] = None) -> bool:
        """
        导出当前态势到文件
        
        Args:
            filename: 文件名（可选）
            
        Returns:
            bool: 导出是否成功
        """
        state = self.get_state()
        if state is None:
            return False
        
        if filename is None:
            filename = f"simulation_export_{time.strftime('%Y%m%d_%H%M%S')}.json"
        
        try:
            with open(filename, 'w', encoding='utf-8') as f:
                json.dump(self._state.__dict__, f, indent=2, ensure_ascii=False, default=str)
            return True
        except:
            return False
    
    def step(self, duration: float = 0.1) -> Optional[SimulationState]:
        """
        执行一步仿真并返回状态
        
        Args:
            duration: 等待时间（秒）
            
        Returns:
            SimulationState: 更新后的状态
        """
        time.sleep(duration)
        return self.get_state()
    
    def close(self):
        """关闭客户端连接"""
        self._connected = False
        self._state = None
    
    def __enter__(self):
        return self
    
    def __exit__(self, exc_type, exc_val, exc_tb):
        self.close()
        return False


def create_default_config(usv_count: int = 3, drones_per_usv: int = 2) -> Dict:
    """
    创建默认配置
    
    Args:
        usv_count: USV数量
        drones_per_usv: 每艘USV的载机数量
        
    Returns:
        Dict: 配置字典
    """
    import math
    
    usvs = []
    for i in range(usv_count):
        angle = 2 * math.pi * i / usv_count
        radius = 80
        usvs.append({
            "id": f"USV-{i+1}",
            "position": {
                "x": radius * math.cos(angle),
                "y": radius * math.sin(angle)
            },
            "heading": angle + math.pi/2,
            "speed": 8,
            "targetSpeed": 10,
            "targetHeading": angle + math.pi/2,
            "drones": drones_per_usv
        })
    
    return {
        "scenario": {
            "name": "默认场景",
            "description": f"{usv_count}艘无人艇编队"
        },
        "usvs": usvs,
        "uavs": [],
        "simulation": {
            "speed": 1.0,
            "usvMaxSpeed": 15,
            "uavMaxSpeed": 50
        }
    }


if __name__ == "__main__":
    print("=" * 60)
    print("无人艇群仿真系统 - 环境客户端测试")
    print("=" * 60)
    
    client = EnvClient()
    
    print("\n1. 连接后端...")
    if client.connect():
        print("✓ 连接成功")
    else:
        print("✗ 连接失败，请确保后端服务已启动")
        exit(1)
    
    print("\n2. 初始化仿真环境...")
    config = create_default_config(usv_count=3)
    if client.initialize(config=config):
        print("✓ 初始化成功")
    else:
        print("✗ 初始化失败")
        exit(1)
    
    print("\n3. 获取态势状态...")
    state = client.get_state()
    if state:
        print(f"✓ 仿真时间: {state.sim_time:.1f}s")
        print(f"✓ USV数量: {state.statistics.usv_count}")
        print(f"✓ UAV数量: {state.statistics.uav_count}")
    
    print("\n4. 控制USV...")
    if client.control_usv_deg("USV-1", speed=12, heading_deg=45):
        print("✓ USV-1控制命令已发送")
    
    print("\n5. 添加新USV...")
    if client.add_usv("USV-4", x=150, y=150, heading=0, speed=5):
        print("✓ USV-4已添加")
    
    print("\n6. 删除USV...")
    if client.remove_usv("USV-4"):
        print("✓ USV-4已删除")
    
    print("\n7. 关闭连接...")
    client.close()
    print("✓ 已关闭")
    
    print("\n" + "=" * 60)
    print("测试完成！")
    print("=" * 60)
