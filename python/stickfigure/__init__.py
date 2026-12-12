"""The stick figure runner: pose (level 1), algorithms and tuning (level 2), points, drawing and SVG."""

from .pose import NEAR, FAR, JOINTS, JointInfo, Pose, standing_pose
from .proportions import (PROPORTION_KEYS, PROPORTION_PRESETS, STANDARD_PROPORTIONS, DEFAULT_BODY, Body, Proportions,
                          ProportionPreset, body_from_proportions, proportion_preset)
from .stride import (HEIGHT_M, TOP_KMH, CHANGE_KMH, StrideClock, steps_per_minute, strides_per_second, stride_length,
                     stance_share, effective_speed, gait_name)
from .algorithms import ALGORITHMS, AlgorithmInfo, algorithm_info
from .model import FigureModel, Tuning, DEFAULT_TUNING, STEEPEST
from .climb import CLIMB, ClimbShape, climb_stance, climb_stride_length, climb_strides_per_second
from .animation import FigureAnimation
from .skeleton import Point, LegPoints, ArmPoints, FigurePoints, skeleton
from .drawing import (STYLES, VIEW_BOX, MIN_STROKE_PX, MIN_HEAD_PX, Style, ViewBox, StrokeItem, CircleItem,
                      FigureDrawing, style_by_id, draw_figure)
from .svg import SvgColours, PAGE_COLOURS, view_box_attribute, figure_svg_markup, figure_svg, animated_figure_svg
