# Shiro v1 角色包

单个 .shiro 文件使用 ZIP 容器，根目录恰好有三项。文件名区分大小写，不包含脚本。

| 文件 | 结构 |
| --- | --- |
| model.json | UTF-8 清单，最多 4 MiB |
| mesh.bin | 小端 Float32 标量数组，最多 32 MiB |
| texture.png | 单张 RGBA 图集，最大 8192 × 8192，最多 64 MiB |

## 坐标和参数

清单的 format 为 shiro，version 为整数 1。size 为画布宽高，原点在左上，向右和向下为正。parameters 按名称索引，每项为 [最小值, 默认值, 最大值]。例如 ParamAngleY 使用 [-20,0,20]。头部、眨眼和口型可在桌面端映射。expressions 由含 name、paramsList 的对象组成，列表项为 Id、Value、Blend。Blend 支持 Add、Multiply 或 Overwrite。

## 变形层

layers 按父级在前排列。每层有唯一 id、名称 name、父级 parent、类型 type、基础轨道 shape 和附加变形 mix。根层 parent 为 null。mesh.bin 内所有偏移以 **浮点数个数** 为单位。坐标按 x、y 交错存储。

- grid 表示 cols 列、rows 行的四边形格子。每个关键形状是按行排列的 (cols+1) × (rows+1) 个控制点。子级使用局部单位方形坐标，逐格双线性变形，超出边界的点按边缘格外推。
- pivot 的每个关键形状为 [中心 X, 中心 Y, 顺时针角度, 缩放]。rest 为初始角度。中心经过父级变形，方向继承父级局部纵轴，子级坐标按像素计算。
- mesh 有 count 个顶点，base 指向初始坐标，uv 指向图集中左上为原点的 0 到 1 坐标。triangles 为扁平的三角形索引数组，clip 为遮罩网格 id 数组。order 从小到大绘制，alpha 为初始不透明度。shape 记录相对 base 的位移。tracks 中可选 OPACITY、DRAW_ORDER 和 MULTIPLY_COLOR，分别占 1、1、3 个标量。

## 轨道与叠加

轨道格式为 [轴数组, 起始偏移]。每个轴为 [参数名, 升序关键值数组]，最多五轴。所有关键形状连续存储，最后一轴变化最快。没有轴时始终读取一帧。运行时在邻近关键值之间进行多线性插值。

mix 是 [参数名, 升序关键值数组, 起始偏移, 限制列表] 的数组。这里存放相对于默认形状的增量。每个限制为 [参数名, [[输入值, 权重], ...]]。多个限制取最小权重。

## 动态

springs 中每组包含 inputs、outputs、joints、travel 和 tilt。每个输入为 [参数名, X 或 Y 或 Angle, 增益]，travel 控制平移范围，tilt 控制角度范围。每节为 [响应系数, 惯性, 加速度系数, 长度]。输出为 [参数名, 从 1 开始的节序号, 增益]。引擎分小步积分，再将角度增量叠加到当前帧参数并限制在定义范围内。

v1 仅验证过小扒菜。应用内演示、眨眼和耳朵动作在 animate.js 和 draw.js 定义，目前没有通用动作编辑器、多图集或任意第三方工程转换器。
