#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
无人艇群仿真系统 - Python客户端 v3.0
支持场景初始化、载体控制和航路点控制
"""

import requests
import json
import time
import sys
import os
from typing import Dict, Any, Optional, List

def _load_config_url():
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

BASE_URL = _load_config_url()

class Colors:
    HEADER = '\033[95m'
    BLUE = '\033[94m'
    CYAN = '\033[96m'
    GREEN = '\033[92m'
    YELLOW = '\033[93m'
    RED = '\033[91m'
    ENDC = '\033[0m'
    BOLD = '\033[1m'
    UNDERLINE = '\033[4m'

def print_banner():
    print(f"""
{Colors.CYAN}{Colors.BOLD}╔════════════════════════════════════════════════════════════════════╗
║                                                                    ║
║         🚢  无人艇群仿真系统 - Python 控制台 v3.0 🚁                ║
║                                                                    ║
╚════════════════════════════════════════════════════════════════════╝{Colors.ENDC}
    """)

def print_menu():
    print(f"""
{Colors.CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.ENDC}
{Colors.YELLOW}  菜单选项：{Colors.ENDC}
{Colors.GREEN}
  场景管理:
  1. 初始化场景配置
  2. 查看完整态势数据
  
  USV控制:
  3. 控制USV航速和航向
  4. 设置USV航路点
  
  UAV控制:
  5. 控制UAV航速和航向
  6. 设置UAV航路点
  7. 发射无人机
  8. 降落无人机
  9. 清除载体航路点
  
  工具:
  10. 查看统计信息
  11. 监控模式（实时显示）
  12. 导出态势数据
  13. 帮助信息
  
  0. 退出
{Colors.ENDC}
{Colors.CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.ENDC}
    """)

def print_help():
    print(f"""
{Colors.CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.ENDC}
{Colors.YELLOW}  帮助信息：{Colors.ENDC}

{Colors.GREEN}场景初始化：{Colors.ENDC}
  python client.py
  选择菜单项1初始化场景，或直接导入JSON文件

{Colors.YELLOW}场景JSON格式：{Colors.ENDC}
  {{
    "global_config": {{
      "bounds": 500,
      "simSpeed": 1.0,
      "maxDrones": 2
    }},
    "usvs": [
      {{
        "id": 1,
        "x": 0,
        "y": 100,
        "heading": 0,
        "speed": 0,
        "drones": 2,
        "waypoints": [
          {{"x": 100, "y": 100, "speed": 8}},
          {{"x": 200, "y": -50, "speed": 10}}
        ]
      }}
    ]
  }}

{Colors.GREEN}航路点控制示例：{Colors.ENDC}
  USV航路点格式:
  {{
    "id": "USV-1",
    "waypoints": [
      {{"x": 50, "y": 50, "speed": 8}},
      {{"x": 100, "y": 0, "speed": 10}}
    ]
  }}
  
  UAV航路点格式:
  {{
    "id": "UAV-1", 
    "waypoints": [
      {{"x": 50, "y": 50, "altitude": 100, "speed": 20}},
      {{"x": 100, "y": 0, "altitude": 150, "speed": 25}}
    ]
  }}

{Colors.GREEN}API接口：{Colors.ENDC}
  POST /api/scenario/init   - 初始化场景
  POST /api/usv/control    - 控制USV
  POST /api/usv/waypoints  - 设置USV航路点
  POST /api/uav/control    - 控制UAV
  POST /api/uav/waypoints  - 设置UAV航路点
  DELETE /api/usv/waypoints/{usv_id} - 清除USV航路点
  DELETE /api/uav/waypoints/{uav_id} - 清除UAV航路点

{Colors.CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.ENDC}
    """)

class SimulationClient:
    def __init__(self):
        self.base_url = BASE_URL
        self.connected = False
        
        print(f"{Colors.YELLOW}正在连接仿真系统...{Colors.ENDC}")
        
        try:
            response = requests.get(f"{self.base_url}/", timeout=5)
            if response.status_code == 200:
                self.connected = True
                print(f"{Colors.GREEN}✓ 连接成功！{Colors.ENDC}\n")
            else:
                print(f"{Colors.RED}✗ 连接失败：服务器返回错误状态码{Colors.ENDC}")
        except requests.exceptions.ConnectionError:
            print(f"{Colors.RED}✗ 连接失败：无法连接到 {self.base_url}{Colors.ENDC}")
            print(f"{Colors.YELLOW}提示：请确保后端服务已启动（python server.py）{Colors.ENDC}")
        except requests.exceptions.Timeout:
            print(f"{Colors.RED}✗ 连接超时{Colors.ENDC}")
    
    def init_scenario(self, scenario_data: Dict[str, Any]) -> bool:
        try:
            response = requests.post(
                f"{self.base_url}/api/scenario/init",
                json=scenario_data,
                timeout=5
            )
            result = response.json()
            return result.get('success', False)
        except Exception as e:
            print(f"{Colors.RED}✗ 初始化失败：{str(e)}{Colors.ENDC}")
            return False

    def quick_init(self, options: Optional[Dict] = None) -> bool:
        try:
            response = requests.post(
                f"{self.base_url}/api/scenario/quick-init",
                json=options or {},
                timeout=5
            )
            result = response.json()
            if result.get('success'):
                print(f"{Colors.GREEN}✓ 快速初始化成功{Colors.ENDC}")
            return result.get('success', False)
        except Exception as e:
            print(f"{Colors.RED}✗ 快速初始化失败：{str(e)}{Colors.ENDC}")
            return False

    def start_simulation(self) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/simulation/start", json={}, timeout=5)
            result = response.json()
            if result.get('success'):
                print(f"{Colors.GREEN}✓ 仿真开始{Colors.ENDC}")
            return result.get('success', False)
        except Exception as e:
            print(f"{Colors.RED}✗ 操作失败：{str(e)}{Colors.ENDC}")
            return False

    def pause_simulation(self) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/simulation/pause", json={}, timeout=5)
            result = response.json()
            if result.get('success'):
                print(f"{Colors.GREEN}✓ 仿真暂停{Colors.ENDC}")
            return result.get('success', False)
        except Exception as e:
            print(f"{Colors.RED}✗ 操作失败：{str(e)}{Colors.ENDC}")
            return False

    def resume_simulation(self) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/simulation/resume", json={}, timeout=5)
            result = response.json()
            if result.get('success'):
                print(f"{Colors.GREEN}✓ 仿真恢复{Colors.ENDC}")
            return result.get('success', False)
        except Exception as e:
            print(f"{Colors.RED}✗ 操作失败：{str(e)}{Colors.ENDC}")
            return False

    def reset_simulation(self) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/simulation/reset", json={}, timeout=5)
            result = response.json()
            if result.get('success'):
                print(f"{Colors.GREEN}✓ 仿真重置{Colors.ENDC}")
            return result.get('success', False)
        except Exception as e:
            print(f"{Colors.RED}✗ 操作失败：{str(e)}{Colors.ENDC}")
            return False

    def end_simulation(self) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/simulation/end", json={}, timeout=5)
            result = response.json()
            if result.get('success'):
                print(f"{Colors.GREEN}✓ 仿真结束{Colors.ENDC}")
            return result.get('success', False)
        except Exception as e:
            print(f"{Colors.RED}✗ 操作失败：{str(e)}{Colors.ENDC}")
            return False

    def get_sim_time(self) -> float:
        try:
            response = requests.get(f"{self.base_url}/api/simulation/time", timeout=5)
            return response.json().get('simTime', 0)
        except:
            return 0

    def set_simulation_speed(self, speed: float) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/simulation/speed", json={"value": speed}, timeout=5)
            result = response.json()
            return result.get('success', False)
        except:
            return False

    def get_config(self) -> Optional[Dict]:
        try:
            response = requests.get(f"{self.base_url}/api/config", timeout=5)
            return response.json()
        except:
            return None

    def set_config(self, config: Dict) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/config", json={"config": config}, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def get_boundary_points(self) -> Optional[List]:
        try:
            response = requests.get(f"{self.base_url}/api/boundary", timeout=5)
            return response.json().get('points', [])
        except:
            return None

    def set_boundary_points(self, points: List[Dict]) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/boundary", json={"points": points}, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def set_fog_enabled(self, enabled: bool) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/fog/enabled", json={"value": 1 if enabled else 0}, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def clear_fog(self) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/fog/clear", json={}, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def set_camera(self, x: Optional[float] = None, y: Optional[float] = None, zoom: Optional[float] = None) -> bool:
        try:
            data = {}
            if x is not None: data["x"] = x
            if y is not None: data["y"] = y
            if zoom is not None: data["zoom"] = zoom
            response = requests.post(f"{self.base_url}/api/camera/set", json=data, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def look_at(self, x: float, y: float, zoom: Optional[float] = None) -> bool:
        try:
            data = {"x": x, "y": y}
            if zoom is not None: data["zoom"] = zoom
            response = requests.post(f"{self.base_url}/api/camera/look-at", json=data, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def add_usv(self, id: Optional[str] = None, x: float = 0, y: float = 0,
                heading: float = 0, speed: float = 0, drones: int = 1) -> bool:
        try:
            data = {"id": id, "x": x, "y": y, "heading": heading, "speed": speed, "drones": drones}
            response = requests.post(f"{self.base_url}/api/usv/add", json=data, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def remove_usv(self, usv_id: str) -> bool:
        try:
            response = requests.delete(f"{self.base_url}/api/usv/remove/{usv_id}", timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def stop_usv(self, usv_id: str) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/usv/stop/{usv_id}", json={}, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def stop_all_usvs(self) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/usv/stop-all", json={}, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def add_rescue_target(self, x: float = 0, y: float = 0, wait_time: float = 7200,
                          label: Optional[str] = None) -> bool:
        try:
            data = {"x": x, "y": y, "waitTime": wait_time}
            if label: data["label"] = label
            response = requests.post(f"{self.base_url}/api/rescue/add", json=data, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def add_rescue_targets(self, targets: List[Dict]) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/rescue/add-batch", json={"targets": targets}, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def remove_rescue_target(self, target_id: str) -> bool:
        try:
            response = requests.delete(f"{self.base_url}/api/rescue/remove/{target_id}", timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def start_rescue_timer(self, target_id: Optional[str] = None) -> bool:
        try:
            data = {"targetId": target_id}
            response = requests.post(f"{self.base_url}/api/rescue/start-timer", json=data, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def start_all_rescue_timers(self) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/rescue/start-all-timers", json={}, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def get_rescue_targets(self) -> Optional[List]:
        try:
            response = requests.get(f"{self.base_url}/api/rescue/list", timeout=5)
            return response.json().get('targets', [])
        except:
            return None

    def clear_rescue_targets(self) -> bool:
        try:
            response = requests.delete(f"{self.base_url}/api/rescue/clear", timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def set_rescue_distance(self, distance: float) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/rescue/distance", json={"value": distance}, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def get_rescue_distance(self) -> float:
        try:
            response = requests.get(f"{self.base_url}/api/rescue/distance", timeout=5)
            return response.json().get('distance', 20)
        except:
            return 20

    def set_rescue_time(self, time_val: float) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/rescue/time", json={"value": time_val}, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def get_rescue_time(self) -> float:
        try:
            response = requests.get(f"{self.base_url}/api/rescue/time", timeout=5)
            return response.json().get('time', 10)
        except:
            return 10

    def add_salvage_item(self, x: float = 0, y: float = 0, label: Optional[str] = None) -> bool:
        try:
            data = {"x": x, "y": y}
            if label: data["label"] = label
            response = requests.post(f"{self.base_url}/api/salvage/add", json=data, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def add_salvage_items(self, items: List[Dict]) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/salvage/add-batch", json={"items": items}, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def remove_salvage_item(self, item_id: str) -> bool:
        try:
            response = requests.delete(f"{self.base_url}/api/salvage/remove/{item_id}", timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def get_salvage_items(self) -> Optional[List]:
        try:
            response = requests.get(f"{self.base_url}/api/salvage/list", timeout=5)
            return response.json().get('items', [])
        except:
            return None

    def clear_salvage_items(self) -> bool:
        try:
            response = requests.delete(f"{self.base_url}/api/salvage/clear", timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def set_salvage_distance(self, distance: float) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/salvage/distance", json={"value": distance}, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def get_salvage_distance(self) -> float:
        try:
            response = requests.get(f"{self.base_url}/api/salvage/distance", timeout=5)
            return response.json().get('distance', 20)
        except:
            return 20

    def set_salvage_time(self, time_val: float) -> bool:
        try:
            response = requests.post(f"{self.base_url}/api/salvage/time", json={"value": time_val}, timeout=5)
            return response.json().get('success', False)
        except:
            return False

    def get_salvage_time(self) -> float:
        try:
            response = requests.get(f"{self.base_url}/api/salvage/time", timeout=5)
            return response.json().get('time', 30)
        except:
            return 30
    
    def load_scenario_from_file(self, config_path: str) -> bool:
        """从文件加载场景配置"""
        try:
            with open(config_path, 'r', encoding='utf-8') as f:
                config = json.load(f)
            
            print(f"\n{Colors.CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.ENDC}")
            print(f"{Colors.YELLOW}{Colors.BOLD}📂 加载配置文件：{config_path}{Colors.ENDC}\n")
            
            scenario_data = {
                "global_config": config.get("global", config.get("global_config", {})),
                "usvs": config.get("usvs", [])
            }
            
            print(f"{Colors.GREEN}全局配置：{Colors.ENDC}")
            gc = scenario_data["global_config"]
            print(f"  活动范围: {gc.get('bounds', 500)}m")
            print(f"  仿真速度: {gc.get('simSpeed', 1.0)}x")
            print(f"  最大载机: {gc.get('maxDrones', 2)}")
            
            print(f"\n{Colors.GREEN}无人艇配置：{Colors.ENDC}{len(scenario_data['usvs'])} 艘")
            for usv in scenario_data['usvs']:
                wp_count = len(usv.get('waypoints', []))
                print(f"  - USV-{usv['id']}: 位置({usv['x']}, {usv['y']}), "
                      f"航速{usv.get('speed', 0)}m/s, 载机{usv.get('drones', 0)}架"
                      f"{f', 航路点{wp_count}个' if wp_count > 0 else ''}")
            
            print(f"\n{Colors.YELLOW}正在发送到仿真系统...{Colors.ENDC}")
            
            if self.init_scenario(scenario_data):
                print(f"{Colors.GREEN}✓ 场景初始化成功！{Colors.ENDC}\n")
                return True
            else:
                print(f"{Colors.RED}✗ 场景初始化失败{Colors.ENDC}\n")
                return False
                
        except FileNotFoundError:
            print(f"{Colors.RED}✗ 配置文件不存在：{config_path}{Colors.ENDC}")
            return False
        except json.JSONDecodeError:
            print(f"{Colors.RED}✗ 配置文件格式错误：无效的JSON{Colors.ENDC}")
            return False
        except Exception as e:
            print(f"{Colors.RED}✗ 加载配置时出错：{str(e)}{Colors.ENDC}")
            return False
        finally:
            print(f"{Colors.CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.ENDC}\n")
    
    def interactive_init_scenario(self):
        """交互式初始化场景"""
        print(f"\n{Colors.CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.ENDC}")
        print(f"{Colors.YELLOW}{Colors.BOLD}🎯 交互式场景初始化{Colors.ENDC}\n")
        
        bounds = input(f"{Colors.CYAN}活动范围边界 (m，默认500): {Colors.ENDC}").strip()
        bounds = int(bounds) if bounds else 500
        
        sim_speed = input(f"{Colors.CYAN}仿真速度倍率 (默认1.0): {Colors.ENDC}").strip()
        sim_speed = float(sim_speed) if sim_speed else 1.0
        
        max_drones = input(f"{Colors.CYAN}每艘USV最大载机数 (默认2): {Colors.ENDC}").strip()
        max_drones = int(max_drones) if max_drones else 2
        
        usv_count = input(f"{Colors.CYAN}无人艇数量: {Colors.ENDC}").strip()
        usv_count = int(usv_count) if usv_count else 3
        
        usvs = []
        for i in range(usv_count):
            print(f"\n{Colors.GREEN}无人艇 #{i+1}{Colors.ENDC}")
            x = input(f"  X位置 (m): ").strip()
            y = input(f"  Y位置 (m): ").strip()
            heading = input(f"  初始航向 (度): ").strip()
            speed = input(f"  初始航速 (m/s): ").strip()
            drones = input(f"  载机数量: ").strip()
            
            usv = {
                "id": i + 1,
                "x": float(x) if x else 0,
                "y": float(y) if y else 0,
                "heading": float(heading) if heading else 0,
                "speed": float(speed) if speed else 0,
                "drones": int(drones) if drones else 0
            }
            
            add_wp = input(f"  添加航路点? (y/n): ").strip().lower()
            if add_wp == 'y':
                waypoints = []
                while True:
                    print(f"\n    {Colors.CYAN}航路点配置{Colors.ENDC}")
                    wp_x = input(f"    X位置 (m): ").strip()
                    wp_y = input(f"    Y位置 (m): ").strip()
                    wp_speed = input(f"    经过速度 (m/s，留空使用当前速度): ").strip()
                    
                    wp = {
                        "x": float(wp_x) if wp_x else 0,
                        "y": float(wp_y) if wp_y else 0
                    }
                    if wp_speed:
                        wp["speed"] = float(wp_speed)
                    
                    waypoints.append(wp)
                    
                    if input(f"    继续添加航路点? (y/n): ").strip().lower() != 'y':
                        break
                
                usv["waypoints"] = waypoints
            
            usvs.append(usv)
        
        scenario_data = {
            "global_config": {
                "bounds": bounds,
                "simSpeed": sim_speed,
                "maxDrones": max_drones
            },
            "usvs": usvs
        }
        
        print(f"\n{Colors.YELLOW}正在发送到仿真系统...{Colors.ENDC}")
        if self.init_scenario(scenario_data):
            print(f"{Colors.GREEN}✓ 场景初始化成功！{Colors.ENDC}\n")
        else:
            print(f"{Colors.RED}✗ 场景初始化失败{Colors.ENDC}\n")
        
        print(f"{Colors.CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.ENDC}\n")
    
    def get_full_status(self) -> Optional[Dict[str, Any]]:
        """获取完整态势数据"""
        try:
            response = requests.get(f"{self.base_url}/api/status", timeout=5)
            return response.json()
        except:
            return None
    
    def get_all_usvs(self) -> Optional[List[Dict]]:
        """获取所有USV"""
        try:
            response = requests.get(f"{self.base_url}/api/usvs", timeout=5)
            data = response.json()
            return data.get('usvs', [])
        except:
            return None
    
    def get_all_uavs(self) -> Optional[List[Dict]]:
        """获取所有UAV"""
        try:
            response = requests.get(f"{self.base_url}/api/uavs", timeout=5)
            data = response.json()
            return data.get('uavs', [])
        except:
            return None
    
    def get_statistics(self) -> Optional[Dict]:
        """获取统计信息"""
        try:
            response = requests.get(f"{self.base_url}/api/statistics", timeout=5)
            return response.json()
        except:
            return None
    
    def control_usv(self, usv_id: str, speed: Optional[float] = None, 
                    heading: Optional[float] = None) -> bool:
        """控制USV航速和航向"""
        try:
            control_data = {"id": usv_id}
            if speed is not None:
                control_data["speed"] = speed
            if heading is not None:
                control_data["heading"] = heading
            
            response = requests.post(
                f"{self.base_url}/api/usv/control",
                json=control_data,
                timeout=5
            )
            result = response.json()
            if result.get('success'):
                print(f"{Colors.GREEN}✓ USV-{usv_id} 控制命令已发送{Colors.ENDC}")
            return result.get('success', False)
        except Exception as e:
            print(f"{Colors.RED}✗ 控制失败：{str(e)}{Colors.ENDC}")
            return False
    
    def set_usv_waypoints(self, usv_id: str, waypoints: List[Dict]) -> bool:
        """设置USV航路点"""
        try:
            control_data = {
                "id": usv_id,
                "waypoints": waypoints
            }
            
            response = requests.post(
                f"{self.base_url}/api/usv/waypoints",
                json=control_data,
                timeout=5
            )
            result = response.json()
            if result.get('success'):
                print(f"{Colors.GREEN}✓ USV-{usv_id} 航路点设置成功 ({len(waypoints)}个航点){Colors.ENDC}")
            return result.get('success', False)
        except Exception as e:
            print(f"{Colors.RED}✗ 设置航路点失败：{str(e)}{Colors.ENDC}")
            return False
    
    def control_uav(self, uav_id: str, speed: Optional[float] = None,
                   heading: Optional[float] = None, altitude: Optional[float] = None) -> bool:
        """控制UAV"""
        try:
            control_data = {"id": uav_id}
            if speed is not None:
                control_data["speed"] = speed
            if heading is not None:
                control_data["heading"] = heading
            if altitude is not None:
                control_data["altitude"] = altitude
            
            response = requests.post(
                f"{self.base_url}/api/uav/control",
                json=control_data,
                timeout=5
            )
            result = response.json()
            if result.get('success'):
                print(f"{Colors.GREEN}✓ UAV-{uav_id} 控制命令已发送{Colors.ENDC}")
            return result.get('success', False)
        except Exception as e:
            print(f"{Colors.RED}✗ 控制失败：{str(e)}{Colors.ENDC}")
            return False
    
    def set_uav_waypoints(self, uav_id: str, waypoints: List[Dict]) -> bool:
        """设置UAV航路点"""
        try:
            control_data = {
                "id": uav_id,
                "waypoints": waypoints
            }
            
            response = requests.post(
                f"{self.base_url}/api/uav/waypoints",
                json=control_data,
                timeout=5
            )
            result = response.json()
            if result.get('success'):
                print(f"{Colors.GREEN}✓ UAV-{uav_id} 航路点设置成功 ({len(waypoints)}个航点){Colors.ENDC}")
            return result.get('success', False)
        except Exception as e:
            print(f"{Colors.RED}✗ 设置航路点失败：{str(e)}{Colors.ENDC}")
            return False
    
    def clear_waypoints(self, platform_type: str, platform_id: str) -> bool:
        """清除航路点"""
        try:
            response = requests.delete(
                f"{self.base_url}/api/{platform_type}/waypoints/{platform_id}",
                timeout=5
            )
            result = response.json()
            return result.get('success', False)
        except:
            return False
    
    def launch_uav(self, usv_id: str) -> Optional[str]:
        """发射UAV，返回无人机ID"""
        try:
            response = requests.post(
                f"{self.base_url}/api/uav/launch/{usv_id}",
                timeout=5
            )
            result = response.json()
            if result.get('success'):
                uav_id = result.get('uavId')
                if uav_id:
                    print(f"{Colors.GREEN}✓ 从 {usv_id} 发射UAV: {uav_id}{Colors.ENDC}")
                else:
                    print(f"{Colors.GREEN}✓ 从 {usv_id} 发射UAV命令已发送{Colors.ENDC}")
                return uav_id
            return None
        except Exception as e:
            print(f"{Colors.RED}✗ 发射失败：{str(e)}{Colors.ENDC}")
            return None
    
    def land_uav(self, uav_id: str, target_usv_id: Optional[str] = None) -> bool:
        """降落UAV"""
        try:
            url = f"{self.base_url}/api/uav/land/{uav_id}"
            if target_usv_id:
                url += f"?target_usv_id={target_usv_id}"
            
            response = requests.post(url, timeout=5)
            result = response.json()
            if result.get('success'):
                print(f"{Colors.GREEN}✓ UAV-{uav_id} 降落命令已发送{Colors.ENDC}")
            return result.get('success', False)
        except Exception as e:
            print(f"{Colors.RED}✗ 降落失败：{str(e)}{Colors.ENDC}")
            return False
    
    def export_status(self, filename: Optional[str] = None):
        """导出态势数据"""
        status = self.get_full_status()
        if not status:
            print(f"{Colors.RED}✗ 无法获取态势数据{Colors.ENDC}")
            return
        
        if not filename:
            filename = f"simulation_export_{time.strftime('%Y%m%d_%H%M%S')}.json"
        
        try:
            with open(filename, 'w', encoding='utf-8') as f:
                json.dump(status, f, indent=2, ensure_ascii=False)
            print(f"{Colors.GREEN}✓ 数据已导出到：{filename}{Colors.ENDC}")
        except Exception as e:
            print(f"{Colors.RED}✗ 导出失败：{str(e)}{Colors.ENDC}")
    
    def display_status(self):
        """显示完整态势"""
        status = self.get_full_status()
        if not status:
            print(f"{Colors.RED}✗ 无法获取态势数据{Colors.ENDC}")
            return
        
        print(f"\n{Colors.CYAN}{Colors.BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.ENDC}")
        print(f"{Colors.YELLOW}{Colors.BOLD}📊 当前态势 (仿真时间: {status.get('simTime', 0):.1f}s){Colors.ENDC}")
        print(f"{Colors.CYAN}{Colors.BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.ENDC}\n")
        
        stats = status.get('statistics', {})
        print(f"{Colors.GREEN}📈 统计信息：{Colors.ENDC}")
        print(f"   无人艇数量: {Colors.CYAN}{stats.get('usvCount', 0)}{Colors.ENDC}")
        print(f"   无人机数量: {Colors.CYAN}{stats.get('uavCount', 0)}{Colors.ENDC}")
        print(f"   飞行中: {Colors.GREEN}{stats.get('flyingUAVCount', 0)}{Colors.ENDC}")
        print(f"   待命: {Colors.YELLOW}{stats.get('dockedUAVCount', 0)}{Colors.ENDC}\n")
        
        print(f"{Colors.GREEN}🚤 无人艇列表：{Colors.ENDC}")
        for usv in status.get('usvs', []):
            pos = usv['position']
            heading_deg = (usv['heading'] * 180 / 3.14159) % 360
            wp_count = len(usv.get('waypoints', []))
            wp_info = f" {Colors.YELLOW}[航路点:{wp_count}]{Colors.ENDC}" if wp_count > 0 else ""
            
            print(f"   [{Colors.CYAN}{usv['id']}{Colors.ENDC}] "
                  f"位置: ({pos['x']:.1f}, {pos['y']:.1f}) "
                  f"航向: {heading_deg:.1f}° "
                  f"航速: {usv['speed']:.1f}m/s "
                  f"载机: {usv['droneCount']}/{usv['maxDrones']}"
                  f"{wp_info}")
        
        print(f"\n{Colors.GREEN}🚁 无人机列表：{Colors.ENDC}")
        uavs = status.get('uavs', [])
        if not uavs:
            print(f"   {Colors.YELLOW}暂无无人机{Colors.ENDC}")
        else:
            for uav in uavs:
                if uav.get('isFlying'):
                    pos = uav['position']
                    wp_count = len(uav.get('waypoints', []))
                    wp_info = f" {Colors.YELLOW}[航路点:{wp_count}]{Colors.ENDC}" if wp_count > 0 else ""
                    
                    print(f"   [{Colors.YELLOW}{uav['id']}{Colors.ENDC}] "
                          f"位置: ({pos['x']:.1f}, {pos['y']:.1f}) "
                          f"高度: {uav['altitude']:.1f}m "
                          f"航速: {uav['speed']:.1f}m/s "
                          f"状态: {Colors.GREEN}飞行中{Colors.ENDC}"
                          f"{wp_info}")
                else:
                    usv_id = uav.get('usvId', '无')
                    print(f"   [{Colors.YELLOW}{uav['id']}{Colors.ENDC}] "
                          f"状态: {Colors.CYAN}待命{Colors.ENDC} "
                          f"母艇: {usv_id}")
        
        print(f"\n{Colors.CYAN}{Colors.BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.ENDC}\n")
    
    def monitor_mode(self, interval: float = 2.0):
        """监控模式"""
        print(f"\n{Colors.GREEN}{Colors.BOLD}🔄 进入监控模式（按 Ctrl+C 退出）{Colors.ENDC}\n")
        
        try:
            while True:
                status = self.get_full_status()
                if status:
                    os.system('cls' if os.name == 'nt' else 'clear')
                    print_banner()
                    self.display_status()
                time.sleep(interval)
        except KeyboardInterrupt:
            print(f"\n\n{Colors.YELLOW}退出监控模式{Colors.ENDC}\n")

def main():
    if len(sys.argv) > 1:
        config_path = sys.argv[1]
        if os.path.exists(config_path):
            client = SimulationClient()
            if client.connected:
                if client.load_scenario_from_file(config_path):
                    client.display_status()
            return
        else:
            print(f"{Colors.RED}✗ 配置文件不存在：{config_path}{Colors.ENDC}")
            sys.exit(1)
    
    client = SimulationClient()
    
    if not client.connected:
        print(f"\n{Colors.RED}无法连接到仿真系统{Colors.ENDC}")
        sys.exit(1)
    
    print_banner()
    print(f"{Colors.YELLOW}欢迎使用无人艇群仿真系统！{Colors.ENDC}\n")
    
    while True:
        print_menu()
        choice = input(f"{Colors.CYAN}请选择操作 (0-13): {Colors.ENDC}").strip()
        
        if choice == '0':
            print(f"\n{Colors.GREEN}再见！👋{Colors.ENDC}\n")
            break
        
        elif choice == '1':
            interactive_choice = input(f"\n{Colors.CYAN}选择初始化方式：\n1. 交互式输入\n2. 从JSON文件加载\n请选择 (1/2): {Colors.ENDC}").strip()
            
            if interactive_choice == '1':
                client.interactive_init_scenario()
            elif interactive_choice == '2':
                config_file = input(f"{Colors.CYAN}输入配置文件路径: {Colors.ENDC}").strip()
                if os.path.exists(config_file):
                    client.load_scenario_from_file(config_file)
                else:
                    print(f"{Colors.RED}✗ 文件不存在{Colors.ENDC}")
            else:
                print(f"{Colors.RED}✗ 无效选择{Colors.ENDC}")
        
        elif choice == '2':
            client.display_status()
        
        elif choice == '3':
            usvs = client.get_all_usvs()
            if not usvs:
                print(f"{Colors.RED}✗ 无可用USV{Colors.ENDC}")
            else:
                print(f"\n{Colors.GREEN}可用USV：{Colors.ENDC}")
                for usv in usvs:
                    print(f"  - {usv['id']}")
                
                usv_id = input(f"\n{Colors.CYAN}输入USV ID (例如: USV-1): {Colors.ENDC}").strip()
                
                speed_input = input(f"目标航速 (m/s，留空不修改): ").strip()
                speed = float(speed_input) if speed_input else None
                
                heading_input = input(f"目标航向 (度，留空不修改): ").strip()
                heading = float(heading_input) * 3.14159 / 180 if heading_input else None
                
                if speed is not None or heading is not None:
                    client.control_usv(usv_id, speed, heading)
                else:
                    print(f"{Colors.YELLOW}未输入任何控制参数{Colors.ENDC}")
        
        elif choice == '4':
            usvs = client.get_all_usvs()
            if not usvs:
                print(f"{Colors.RED}✗ 无可用USV{Colors.ENDC}")
            else:
                print(f"\n{Colors.GREEN}可用USV：{Colors.ENDC}")
                for usv in usvs:
                    print(f"  - {usv['id']}")
                
                usv_id = input(f"\n{Colors.CYAN}输入USV ID: {Colors.ENDC}").strip()
                
                waypoints = []
                print(f"\n{Colors.YELLOW}添加航路点（输入空X退出）:{Colors.ENDC}")
                
                while True:
                    x_input = input(f"  X位置 (m): ").strip()
                    if not x_input:
                        break
                    
                    y_input = input(f"  Y位置 (m): ").strip()
                    speed_input = input(f"  经过速度 (m/s，留空使用当前速度): ").strip()
                    
                    wp = {
                        "x": float(x_input),
                        "y": float(y_input) if y_input else 0
                    }
                    if speed_input:
                        wp["speed"] = float(speed_input)
                    
                    waypoints.append(wp)
                    print(f"  {Colors.GREEN}✓ 已添加航路点 #{len(waypoints)}{Colors.ENDC}")
                
                if waypoints:
                    client.set_usv_waypoints(usv_id, waypoints)
        
        elif choice == '5':
            uavs = client.get_all_uavs()
            if not uavs:
                print(f"{Colors.RED}✗ 无可用UAV{Colors.ENDC}")
            else:
                flying_uavs = [u for u in uavs if u.get('isFlying')]
                if not flying_uavs:
                    print(f"{Colors.RED}✗ 没有飞行中的UAV{Colors.ENDC}")
                else:
                    print(f"\n{Colors.GREEN}飞行中的UAV：{Colors.ENDC}")
                    for uav in flying_uavs:
                        print(f"  - {uav['id']}")
                    
                    uav_id = input(f"\n{Colors.CYAN}输入UAV ID: {Colors.ENDC}").strip()
                    
                    speed_input = input(f"目标航速 (m/s，留空不修改): ").strip()
                    speed = float(speed_input) if speed_input else None
                    
                    heading_input = input(f"目标航向 (度，留空不修改): ").strip()
                    heading = float(heading_input) * 3.14159 / 180 if heading_input else None
                    
                    altitude_input = input(f"目标高度 (m，留空不修改): ").strip()
                    altitude = float(altitude_input) if altitude_input else None
                    
                    if speed is not None or heading is not None or altitude is not None:
                        client.control_uav(uav_id, speed, heading, altitude)
                    else:
                        print(f"{Colors.YELLOW}未输入任何控制参数{Colors.ENDC}")
        
        elif choice == '6':
            uavs = client.get_all_uavs()
            if not uavs:
                print(f"{Colors.RED}✗ 无可用UAV{Colors.ENDC}")
            else:
                flying_uavs = [u for u in uavs if u.get('isFlying')]
                if not flying_uavs:
                    print(f"{Colors.RED}✗ 没有飞行中的UAV{Colors.ENDC}")
                else:
                    print(f"\n{Colors.GREEN}飞行中的UAV：{Colors.ENDC}")
                    for uav in flying_uavs:
                        print(f"  - {uav['id']}")
                    
                    uav_id = input(f"\n{Colors.CYAN}输入UAV ID: {Colors.ENDC}").strip()
                    
                    waypoints = []
                    print(f"\n{Colors.YELLOW}添加航路点（输入空X退出）:{Colors.ENDC}")
                    
                    while True:
                        x_input = input(f"  X位置 (m): ").strip()
                        if not x_input:
                            break
                        
                        y_input = input(f"  Y位置 (m): ").strip()
                        altitude_input = input(f"  目标高度 (m): ").strip()
                        speed_input = input(f"  经过速度 (m/s，留空使用当前速度): ").strip()
                        
                        wp = {
                            "x": float(x_input),
                            "y": float(y_input) if y_input else 0,
                            "altitude": float(altitude_input) if altitude_input else 100
                        }
                        if speed_input:
                            wp["speed"] = float(speed_input)
                        
                        waypoints.append(wp)
                        print(f"  {Colors.GREEN}✓ 已添加航路点 #{len(waypoints)}{Colors.ENDC}")
                    
                    if waypoints:
                        client.set_uav_waypoints(uav_id, waypoints)
        
        elif choice == '7':
            usvs = client.get_all_usvs()
            if not usvs:
                print(f"{Colors.RED}✗ 无可用USV{Colors.ENDC}")
            else:
                print(f"\n{Colors.GREEN}可用USV：{Colors.ENDC}")
                for usv in usvs:
                    print(f"  - {usv['id']} (载机: {usv.get('droneCount', 0)}/{usv.get('maxDrones', 0)})")
                
                usv_id = input(f"\n{Colors.CYAN}输入USV ID: {Colors.ENDC}").strip()
                client.launch_uav(usv_id)
        
        elif choice == '8':
            uavs = client.get_all_uavs()
            if not uavs:
                print(f"{Colors.RED}✗ 无可用UAV{Colors.ENDC}")
            else:
                flying_uavs = [u for u in uavs if u.get('isFlying')]
                if not flying_uavs:
                    print(f"{Colors.RED}✗ 没有飞行中的UAV{Colors.ENDC}")
                else:
                    print(f"\n{Colors.GREEN}飞行中的UAV：{Colors.ENDC}")
                    for uav in flying_uavs:
                        print(f"  - {uav['id']}")
                    
                    uav_id = input(f"\n{Colors.CYAN}输入UAV ID: {Colors.ENDC}").strip()
                    
                    target_input = input(f"目标USV ID (留空自动选择): ").strip()
                    target_id = target_input if target_input else None
                    
                    client.land_uav(uav_id, target_id)
        
        elif choice == '9':
            print(f"\n{Colors.CYAN}清除航路点：{Colors.ENDC}")
            print(f"1. 清除USV航路点")
            print(f"2. 清除UAV航路点")
            
            choice_clear = input(f"选择 (1/2): {Colors.ENDC}").strip()
            platform_id = input(f"输入平台ID: {Colors.ENDC}").strip()
            
            if choice_clear == '1':
                if client.clear_waypoints('usv', platform_id):
                    print(f"{Colors.GREEN}✓ USV航路点已清除{Colors.ENDC}")
            elif choice_clear == '2':
                if client.clear_waypoints('uav', platform_id):
                    print(f"{Colors.GREEN}✓ UAV航路点已清除{Colors.ENDC}")
        
        elif choice == '10':
            stats = client.get_statistics()
            if stats:
                print(f"\n{Colors.GREEN}📈 统计信息：{Colors.ENDC}")
                for key, value in stats.items():
                    print(f"  {key}: {value}")
            else:
                print(f"{Colors.RED}✗ 无法获取统计信息{Colors.ENDC}")
        
        elif choice == '11':
            try:
                interval = input(f"{Colors.CYAN}输入更新间隔(秒，默认2): {Colors.ENDC}").strip()
                interval_val = float(interval) if interval else 2.0
                client.monitor_mode(interval_val)
            except ValueError:
                print(f"{Colors.RED}✗ 输入无效{Colors.ENDC}")
        
        elif choice == '12':
            filename = input(f"{Colors.CYAN}输入导出文件名 (留空使用默认): {Colors.ENDC}").strip()
            client.export_status(filename if filename else None)
        
        elif choice == '13':
            print_help()
        
        else:
            print(f"{Colors.RED}✗ 无效选择{Colors.ENDC}")
        
        input(f"\n{Colors.YELLOW}按回车键继续...{Colors.ENDC}")

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print(f"\n\n{Colors.GREEN}再见！👋{Colors.ENDC}\n")
        sys.exit(0)
