// Exact V36 level configuration, in display order.
module.exports = [
  {
    "id": 1,
    "name": "初到田埂",
    "n": 6,
    "rows": 2,
    "cols": 6,
    "shape": [
      "......",
      "......",
      "ffffff",
      "ffffff",
      "......",
      "......"
    ],
    "source": {
      "side": "W",
      "row": 2,
      "col": 0
    },
    "sourceRow": 2,
    "blocks": [],
    "pre": 0,
    "challenge": "不用弃件",
    "challengeType": "noDiscard",
    "theme": "2×6 长田 · 基础操作",
    "biome": "garden",
    "tip": "阿石：点击高亮田格铺渠，再点击最后一件可撤回。只使用直管和弯管。",
    "walkOrder": "ESWN",
    "difficulty": 1
  },
  {
    "id": 2,
    "name": "村口菜园",
    "n": 6,
    "rows": 3,
    "cols": 6,
    "shape": [
      "......",
      "ffffff",
      "ffffff",
      "ffffff",
      "......",
      "......"
    ],
    "source": {
      "side": "W",
      "row": 2,
      "col": 0
    },
    "sourceRow": 2,
    "blocks": [],
    "pre": 1,
    "challenge": "形成有效分流",
    "challengeType": "branch",
    "theme": "3×6 菜园 · 学习分流",
    "biome": "garden",
    "tip": "三通能岔出新路线，十字管能向四个方向供水。管件仍然不可自由旋转。",
    "walkOrder": "NESW",
    "difficulty": 1,
    "breadth": true
  },
  {
    "id": 3,
    "name": "石头挡道",
    "n": 6,
    "rows": 3,
    "cols": 6,
    "shape": [
      "......",
      "ffffff",
      "ffrfff",
      "ffffff",
      "......",
      "......"
    ],
    "source": {
      "side": "W",
      "row": 2,
      "col": 0
    },
    "sourceRow": 2,
    "blocks": [
      [
        2,
        2,
        "rock"
      ]
    ],
    "pre": 1,
    "challenge": "清除并灌溉全部石块格",
    "challengeType": "allRocks",
    "theme": "3×6 田地 · 可爆破石块",
    "biome": "courtyard",
    "tip": "阿石：石块也算待灌溉田格！点我的爆破技能，再点石头，清出新的田格。",
    "walkOrder": "NESW",
    "difficulty": 1
  },
  {
    "id": 4,
    "name": "屋后新田",
    "n": 6,
    "rows": 4,
    "cols": 6,
    "shape": [
      "......",
      "fff...",
      "fff...",
      "ffffff",
      "ffffff",
      "......"
    ],
    "source": {
      "side": "W",
      "row": 1,
      "col": 0
    },
    "sourceRow": 1,
    "blocks": [],
    "pre": 1,
    "challenge": "不用弃件",
    "challengeType": "noDiscard",
    "theme": "L形 · 转向练习",
    "biome": "courtyard",
    "tip": "从屋后绕过转角，引水去另一边的农田。",
    "walkOrder": "SENW",
    "difficulty": 2
  },
  {
    "id": 5,
    "name": "修渠小帮手",
    "n": 6,
    "rows": 4,
    "cols": 6,
    "shape": [
      "......",
      "ffffff",
      "ffffff",
      "ff..ff",
      "ff..ff",
      "......"
    ],
    "source": {
      "side": "W",
      "row": 1,
      "col": 0
    },
    "sourceRow": 1,
    "blocks": [],
    "pre": 1,
    "challenge": "不用弃件",
    "challengeType": "noDiscard",
    "theme": "U形 · 扳手教学",
    "biome": "garden",
    "tip": "首通教学：先铺横渠，再将错向竖渠放入指定田格；用赠送的扳手顺时针转成横渠，确认后继续。通关后杂货铺开张。",
    "walkOrder": "ESWN",
    "difficulty": 2
  },
  {
    "id": 6,
    "name": "久旱逢甘霖",
    "n": 6,
    "rows": 5,
    "cols": 6,
    "shape": [
      "ffff..",
      "ffffff",
      ".ffddd",
      ".ffddd",
      "..fddd",
      "......"
    ],
    "source": {
      "side": "W",
      "row": 1,
      "col": 0
    },
    "sourceRow": 1,
    "blocks": [
      [
        2,
        3,
        "dry"
      ],
      [
        2,
        4,
        "dry"
      ],
      [
        2,
        5,
        "dry"
      ],
      [
        3,
        3,
        "dry"
      ],
      [
        3,
        4,
        "dry"
      ],
      [
        3,
        5,
        "dry"
      ],
      [
        4,
        3,
        "dry"
      ],
      [
        4,
        4,
        "dry"
      ],
      [
        4,
        5,
        "dry"
      ]
    ],
    "pre": 1,
    "challenge": "浇透全部干裂田",
    "challengeType": "dryAll",
    "theme": "不规则旱地 · 远端干裂田",
    "biome": "drought",
    "tip": "把水引向远端旱地，干裂田通水后恢复绿意。",
    "walkOrder": "ESWN",
    "difficulty": 3
  },
  {
    "id": 7,
    "name": "林间良田",
    "n": 6,
    "rows": 6,
    "cols": 6,
    "shape": [
      "ffffff",
      "fftfff",
      "fftfff",
      "fffhff",
      "ffffff",
      "ffffff"
    ],
    "source": {
      "side": "E",
      "row": 2,
      "col": 5
    },
    "sourceRow": 2,
    "blocks": [
      [
        1,
        2,
        "tree"
      ],
      [
        2,
        2,
        "tree"
      ],
      [
        3,
        3,
        "house"
      ]
    ],
    "pre": 1,
    "challenge": "不用弃件",
    "challengeType": "noDiscard",
    "theme": "树木房屋 · 保护性障碍",
    "biome": "forest",
    "tip": "树木、房屋不可爆破，也不计入灌溉面积，需要绕过它们。",
    "walkOrder": "WNSE",
    "difficulty": 3
  },
  {
    "id": 8,
    "name": "三岔农田",
    "n": 6,
    "rows": 6,
    "cols": 6,
    "shape": [
      "..ff..",
      "..ff..",
      "ffffff",
      "ffffff",
      "..ff..",
      "..ff.."
    ],
    "source": {
      "side": "N",
      "row": 0,
      "col": 2
    },
    "sourceRow": 0,
    "blocks": [],
    "pre": 1,
    "challenge": "形成有效分流",
    "challengeType": "branch",
    "theme": "分叉农田 · 阿十登场",
    "biome": "forest",
    "tip": "阿十：点击十字技能，再点空田格，可以额外铺一个技能十字渠。",
    "walkOrder": "SENW",
    "difficulty": 3
  },
  {
    "id": 9,
    "name": "山间小径",
    "n": 6,
    "rows": 6,
    "cols": 6,
    "shape": [
      "ff..ff",
      "ff..ff",
      "ffffff",
      "ff..ff",
      "ff..ff",
      "ff..ff"
    ],
    "source": {
      "side": "W",
      "row": 2,
      "col": 0
    },
    "sourceRow": 2,
    "blocks": [],
    "pre": 1,
    "challenge": "两片农田各灌溉≥80%",
    "challengeType": "zones",
    "theme": "双田单通道 · 关键路口",
    "biome": "gorge",
    "tip": "两片田地仅靠中间一行相通，不能提前封死通道。",
    "walkOrder": "ESWN",
    "difficulty": 4,
    "zones": [
      {
        "name": "西田",
        "rect": [
          0,
          0,
          5,
          1
        ]
      },
      {
        "name": "东田",
        "rect": [
          0,
          4,
          5,
          5
        ]
      }
    ]
  },
  {
    "id": 10,
    "name": "石墙之间",
    "n": 6,
    "rows": 6,
    "cols": 6,
    "shape": [
      "ffffff",
      "rfr###",
      "ffffff",
      "####f#",
      "ffffff",
      "ffffff"
    ],
    "source": {
      "side": "W",
      "row": 0,
      "col": 0
    },
    "sourceRow": 0,
    "blocks": [
      [
        1,
        0,
        "rock"
      ],
      [
        1,
        2,
        "rock"
      ],
      [
        1,
        3,
        "high"
      ],
      [
        1,
        4,
        "high"
      ],
      [
        1,
        5,
        "high"
      ],
      [
        3,
        0,
        "high"
      ],
      [
        3,
        1,
        "high"
      ],
      [
        3,
        2,
        "high"
      ],
      [
        3,
        3,
        "high"
      ],
      [
        3,
        5,
        "high"
      ]
    ],
    "pre": 1,
    "challenge": "不用弃件",
    "challengeType": "noDiscard",
    "theme": "双屏障 · 阿实登场",
    "biome": "terrace",
    "tip": "阿实：点改道技能，选一个自铺水渠，再点空田格，即可搬到新位置。",
    "walkOrder": "ESWN",
    "difficulty": 4
  },
  {
    "id": 11,
    "name": "曲径通田",
    "n": 6,
    "rows": 6,
    "cols": 6,
    "shape": [
      "ffffff",
      "f###ff",
      "fffffr",
      "ff###f",
      "ffffff",
      "fff..."
    ],
    "source": {
      "side": "W",
      "row": 0,
      "col": 0
    },
    "sourceRow": 0,
    "blocks": [
      [
        1,
        1,
        "high"
      ],
      [
        1,
        2,
        "high"
      ],
      [
        1,
        3,
        "high"
      ],
      [
        2,
        5,
        "rock"
      ],
      [
        3,
        2,
        "high"
      ],
      [
        3,
        3,
        "high"
      ],
      [
        3,
        4,
        "high"
      ]
    ],
    "pre": 1,
    "challenge": "不用弃件",
    "challengeType": "noDiscard",
    "theme": "错位通道 · 规划转向",
    "biome": "terrace",
    "tip": "穿过错位缺口，留意后续三件材料。",
    "walkOrder": "ESWN",
    "difficulty": 5
  },
  {
    "id": 12,
    "name": "回字农田",
    "n": 6,
    "rows": 6,
    "cols": 6,
    "shape": [
      "ffffff",
      "ffffff",
      "ff..ff",
      "ff..ff",
      "ffffff",
      "ffffff"
    ],
    "source": {
      "side": "W",
      "row": 2,
      "col": 0
    },
    "sourceRow": 2,
    "blocks": [],
    "pre": 1,
    "challenge": "不用弃件",
    "challengeType": "noDiscard",
    "theme": "环形农田 · 阿市登场",
    "biome": "lake",
    "tip": "阿市：点击囤积暂存当前材料，再点技能取回。",
    "walkOrder": "ESWN",
    "difficulty": 4
  },
  {
    "id": 13,
    "name": "水边菜园",
    "n": 7,
    "rows": 6,
    "cols": 7,
    "shape": [
      "fffffff",
      "fffffff",
      "ff...ff",
      "ff...ff",
      "fffffff",
      "fffffff",
      "......."
    ],
    "source": {
      "side": "E",
      "row": 1,
      "col": 6
    },
    "sourceRow": 1,
    "blocks": [],
    "pre": 1,
    "challenge": "不用弃件",
    "challengeType": "noDiscard",
    "theme": "环湖田地 · 两条路线",
    "biome": "lake",
    "tip": "湖心不能铺渠，沿湖选择路线。指南针可推荐当前材料的连接位置。",
    "walkOrder": "WNSE",
    "difficulty": 5
  },
  {
    "id": 14,
    "name": "双泉沃野",
    "n": 7,
    "rows": 6,
    "cols": 7,
    "shape": [
      "fffffff",
      "fffffff",
      ".......",
      ".......",
      "fsfffff",
      "fffffff",
      "......."
    ],
    "source": {
      "side": "W",
      "row": 0,
      "col": 0
    },
    "sourceRow": 0,
    "blocks": [
      [
        4,
        1,
        "spring"
      ]
    ],
    "pre": 1,
    "challenge": "上下田各灌溉≥80%",
    "challengeType": "zones",
    "theme": "上下分区 · 独立泉眼",
    "biome": "creek",
    "tip": "上田靠主水池，下田靠泉眼，两套水路不用连接。",
    "walkOrder": "ESWN",
    "difficulty": 5,
    "zones": [
      {
        "name": "上田",
        "rect": [
          0,
          0,
          1,
          6
        ]
      },
      {
        "name": "下田",
        "rect": [
          4,
          0,
          5,
          6
        ]
      }
    ],
    "horizontalRiver": true
  },
  {
    "id": 15,
    "name": "湖畔丰收",
    "n": 7,
    "rows": 7,
    "cols": 7,
    "shape": [
      "fffffff",
      "fffffff",
      "ff...ff",
      "ff...ff",
      "ff...ff",
      "fffffff",
      "fffffff"
    ],
    "source": {
      "side": "W",
      "row": 1,
      "col": 0
    },
    "sourceRow": 1,
    "blocks": [],
    "pre": 1,
    "challenge": "连通奖励蓄水池",
    "challengeType": "bonus",
    "theme": "环湖 · 奖励池",
    "biome": "lake",
    "tip": "接通田外奖励池可额外得80分；不接也能通关。推车可重抽四件材料。",
    "walkOrder": "ESWN",
    "difficulty": 5,
    "bonusRow": 5
  },
  {
    "id": 16,
    "name": "河谷三亩地",
    "n": 7,
    "rows": 7,
    "cols": 7,
    "shape": [
      "fff.fff",
      "fff.fff",
      "fffffff",
      "...f...",
      "..fff..",
      "..fff..",
      "..fff.."
    ],
    "source": {
      "side": "W",
      "row": 1,
      "col": 0
    },
    "sourceRow": 1,
    "blocks": [],
    "pre": 1,
    "challenge": "形成有效分流",
    "challengeType": "branch",
    "theme": "三片田 · 多级分流",
    "biome": "gorge",
    "tip": "保留中间通向下方的路线。",
    "walkOrder": "ESWN",
    "difficulty": 5
  },
  {
    "id": 17,
    "name": "山石梯田",
    "n": 7,
    "rows": 7,
    "cols": 7,
    "shape": [
      "ff#ffff",
      "ff#ffrf",
      "fffffff",
      "ff#f#ff",
      "ff#f#ff",
      "fffffff",
      "fffffff"
    ],
    "source": {
      "side": "W",
      "row": 0,
      "col": 0
    },
    "sourceRow": 0,
    "blocks": [
      [
        0,
        2,
        "high"
      ],
      [
        1,
        2,
        "high"
      ],
      [
        1,
        5,
        "rock"
      ],
      [
        3,
        2,
        "high"
      ],
      [
        3,
        4,
        "high"
      ],
      [
        4,
        2,
        "high"
      ],
      [
        4,
        4,
        "high"
      ]
    ],
    "pre": 1,
    "challenge": "不用十字道具",
    "challengeType": "noCross",
    "theme": "错位石墙 · 多路径绕行",
    "biome": "terrace",
    "tip": "土坎需绕行，石块可爆破并灌溉。",
    "walkOrder": "ESWN",
    "difficulty": 5
  },
  {
    "id": 18,
    "name": "林泉小筑",
    "n": 7,
    "rows": 7,
    "cols": 7,
    "shape": [
      "fff.fff",
      "ftf.fsf",
      "fff.fff",
      ".......",
      "..fffff",
      "..fhfff",
      "..fffff"
    ],
    "source": {
      "side": "W",
      "row": 1,
      "col": 0
    },
    "sourceRow": 1,
    "blocks": [
      [
        1,
        1,
        "tree"
      ],
      [
        1,
        5,
        "spring"
      ],
      [
        5,
        3,
        "house"
      ]
    ],
    "pre": 1,
    "challenge": "不用弃件",
    "challengeType": "noDiscard",
    "theme": "林泉 · 多源并行",
    "biome": "forest",
    "tip": "多处水源独立供水，以较宽裕的时间完成灌溉。",
    "walkOrder": "ESWN",
    "difficulty": 4,
    "sources": [
      {
        "side": "W",
        "row": 1,
        "col": 0
      },
      {
        "side": "S",
        "row": 6,
        "col": 3
      }
    ]
  },
  {
    "id": 19,
    "name": "九曲水乡",
    "n": 8,
    "rows": 7,
    "cols": 8,
    "shape": [
      "ffffffff",
      "f###ffff",
      "ffffffff",
      "fff###ff",
      "ffffffff",
      "ff###fff",
      "ffffffff",
      "........"
    ],
    "source": {
      "side": "W",
      "row": 0,
      "col": 0
    },
    "sourceRow": 0,
    "blocks": [
      [
        1,
        1,
        "high"
      ],
      [
        1,
        2,
        "high"
      ],
      [
        1,
        3,
        "high"
      ],
      [
        3,
        3,
        "high"
      ],
      [
        3,
        4,
        "high"
      ],
      [
        3,
        5,
        "high"
      ],
      [
        5,
        2,
        "high"
      ],
      [
        5,
        3,
        "high"
      ],
      [
        5,
        4,
        "high"
      ]
    ],
    "pre": 1,
    "challenge": "不用弃件",
    "challengeType": "noDiscard",
    "theme": "曲折田地 · 错位缺口",
    "biome": "terrace",
    "tip": "从多个缺口穿行，利用后续手牌预览。",
    "walkOrder": "ESWN",
    "difficulty": 5
  },
  {
    "id": 20,
    "name": "青禾丰年",
    "n": 8,
    "rows": 8,
    "cols": 8,
    "shape": [
      "fffftfff",
      "ff#ffrff",
      "ffffffsf",
      "fff#ffff",
      "ffffffff",
      "ffff#fff",
      "fsff#fdf",
      "fffffddd"
    ],
    "source": {
      "side": "W",
      "row": 4,
      "col": 0
    },
    "sourceRow": 4,
    "blocks": [
      [
        0,
        4,
        "tree"
      ],
      [
        1,
        2,
        "high"
      ],
      [
        1,
        5,
        "rock"
      ],
      [
        2,
        6,
        "spring"
      ],
      [
        3,
        3,
        "high"
      ],
      [
        5,
        4,
        "high"
      ],
      [
        6,
        1,
        "spring"
      ],
      [
        6,
        4,
        "high"
      ],
      [
        6,
        6,
        "dry"
      ],
      [
        7,
        5,
        "dry"
      ],
      [
        7,
        6,
        "dry"
      ],
      [
        7,
        7,
        "dry"
      ]
    ],
    "pre": 1,
    "challenge": "连通奖励蓄水池",
    "challengeType": "bonus",
    "theme": "综合田地 · 多水源",
    "biome": "harvest",
    "tip": "综合利用泉眼、石块、土坎与旱地，争取接通奖励池。",
    "walkOrder": "ESWN",
    "difficulty": 5,
    "bonusRow": 5
  }
];
