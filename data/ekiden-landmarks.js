// Curated geographic landmarks along each leg of the Three Major Ekidens.
// `art` points to original watercolor vignettes in assets/landmarks/<file>.
// Coordinates are distance (km) from the start of that leg.
export const EKIDEN_LANDMARKS = {
  zen: {
    1: [
      { km: 1.6, art: 'atsuta_shrine.webp', label: { ja: '熱田神宮西門', zh: '热田神宫西门', 'zh-Hant': '熱田神宮西門' } },
      { km: 6.4, art: 'nagoya_port.webp', label: { ja: '庄内川・名古屋港', zh: '庄内川·名古屋港', 'zh-Hant': '庄內川・名古屋港' } }
    ],
    2: [
      { km: 2.2, art: 'overpass_bridge.webp', label: { ja: '新川・堤防付近', zh: '新川·堤防附近', 'zh-Hant': '新川・堤防附近' } },
      { km: 7.4, art: 'kisosansen.webp', label: { ja: '木曽三川・長良川橋', zh: '木曾三川·长良川桥', 'zh-Hant': '木曾三川・長良川橋' } }
    ],
    3: [
      { km: 2.8, art: 'kisosansen.webp', label: { ja: '揖斐川橋梁付近', zh: '揖斐川桥梁附近', 'zh-Hant': '揖斐川橋梁附近' } },
      { km: 9.2, art: 'yokkaichi_port.webp', label: { ja: '霞ヶ浦緑地・四日市港', zh: '霞浦绿地·四日市港', 'zh-Hant': '霞浦綠地・四日市港' } }
    ],
    4: [
      { km: 2.8, art: 'yokkaichi_port.webp', label: { ja: '四日市沿岸', zh: '四日市沿岸', 'zh-Hant': '四日市沿岸' } },
      { km: 8.4, art: 'suzuka_road.webp', label: { ja: '鈴鹿・伊勢街道', zh: '铃鹿·伊势街道', 'zh-Hant': '鈴鹿・伊勢街道' } }
    ],
    5: [
      { km: 3.6, art: 'suzuka_road.webp', label: { ja: '鈴鹿・白子街道', zh: '铃鹿·白子街道', 'zh-Hant': '鈴鹿・白子街道' } },
      { km: 9.2, art: 'akogi_bay.webp', label: { ja: '伊勢湾沿い・河芸', zh: '伊势湾沿岸·河芸', 'zh-Hant': '伊勢灣沿岸・河芸' } }
    ],
    6: [
      { km: 4.9, art: 'overpass_bridge.webp', pointAtPeak: true, label: { ja: '跨線橋付近', zh: '跨线桥附近', 'zh-Hant': '跨線橋附近' }, sub: { ja: '（最高点 8.4m）', zh: '（最高点 8.4m）', 'zh-Hant': '（最高點 8.4m）' } },
      { km: 8.0, art: 'tsu_castle.webp', label: { ja: '津城跡（お城公園）', zh: '津城迹（津城公园）', 'zh-Hant': '津城跡（津城公園）' } },
      { km: 10.8, art: 'akogi_bay.webp', label: { ja: '阿漕浦・伊勢湾', zh: '阿漕浦·伊势湾', 'zh-Hant': '阿漕浦・伊勢灣' } }
    ],
    7: [
      { km: 5.0, art: 'akogi_bay.webp', label: { ja: '雲出川・津南岸', zh: '云出川·津南岸', 'zh-Hant': '雲出川・津南岸' } },
      { km: 12.2, art: 'matsusaka_castle.webp', label: { ja: '松阪城跡・城下町', zh: '松阪城迹·城下町', 'zh-Hant': '松阪城跡・城下町' } }
    ],
    8: [
      { km: 10.6, art: 'kisosansen.webp', label: { ja: '宮川橋・伊勢平野', zh: '宫川桥·伊势平原', 'zh-Hant': '宮川橋・伊勢平原' } },
      { km: 17.0, art: 'ise_ujibashi.webp', label: { ja: '伊勢神宮内宮・宇治橋', zh: '伊势神宫内宫·宇治桥', 'zh-Hant': '伊勢神宮內宮・宇治橋' } }
    ]
  },
  izu: {
    1: [
      { km: 1.5, art: 'izumo_taisha.webp', label: { ja: '出雲大社正面鳥居', zh: '出云大社正面鸟居', 'zh-Hant': '出雲大社正面鳥居' } },
      { km: 5.2, art: 'izumo_pine_road.webp', label: { ja: '浜山公園・松並木', zh: '滨山公园·松林道', 'zh-Hant': '濱山公園・松林道' } }
    ],
    2: [
      { km: 2.5, art: 'kisosansen.webp', label: { ja: '神立橋（斐伊川）', zh: '神立桥（斐伊川）', 'zh-Hant': '神立橋（斐伊川）' } },
      { km: 4.5, art: 'izumo_pine_road.webp', label: { ja: '斐川町・出雲平野', zh: '斐川町·出云平原', 'zh-Hant': '斐川町・出雲平原' } }
    ],
    3: [
      { km: 3.0, art: 'izumo_pine_road.webp', label: { ja: '出雲平野', zh: '出云平原', 'zh-Hant': '出雲平原' } },
      { km: 6.4, art: 'izumo_momen_kaido.webp', label: { ja: '平田・木綿街道', zh: '平田·木棉街道', 'zh-Hant': '平田・木棉街道' } }
    ],
    4: [
      { km: 2.2, art: 'izumo_momen_kaido.webp', label: { ja: '平田・国道431号', zh: '平田·国道431号', 'zh-Hant': '平田・國道431號' } },
      { km: 4.8, art: 'izumo_pine_road.webp', label: { ja: '鳶巣付近', zh: '鸢巢附近', 'zh-Hant': '鳶巢附近' } }
    ],
    5: [
      { km: 2.2, art: 'izumo_pine_road.webp', label: { ja: '出雲北山麓・国道431号', zh: '出云北山麓·国道431号', 'zh-Hant': '出雲北山麓・國道431號' } },
      { km: 5.0, art: 'shimane_winery.webp', label: { ja: '島根ワイナリー・葡萄温室', zh: '岛根葡萄酒庄·葡萄温室', 'zh-Hant': '島根葡萄酒莊・葡萄溫室' } }
    ],
    6: [
      { km: 4.2, art: 'izumo_taisha.webp', label: { ja: '神門通り・浜山', zh: '神门通·滨山', 'zh-Hant': '神門通・濱山' } },
      { km: 8.6, art: 'izumo_dome.webp', label: { ja: '出雲ドーム', zh: '出云巨蛋', 'zh-Hant': '出雲巨蛋' } }
    ]
  },
  hak: {
    1: [
      { km: 3.6, art: 'hakone_nihonbashi.webp', label: { ja: '大手町・日本橋', zh: '大手町·日本桥', 'zh-Hant': '大手町・日本橋' } },
      { km: 9.8, art: 'overpass_bridge.webp', label: { ja: '八ツ山橋・品川', zh: '八山桥·品川', 'zh-Hant': '八山橋・品川' } },
      { km: 17.6, art: 'hakone_rokugo_bridge.webp', label: { ja: '六郷橋（多摩川）', zh: '六乡桥（多摩川）', 'zh-Hant': '六鄉橋（多摩川）' } }
    ],
    2: [
      { km: 8.2, art: 'nagoya_port.webp', label: { ja: '横浜駅前・港沿い', zh: '横滨站前·港区', 'zh-Hant': '橫濱站前・港區' } },
      { km: 16.0, art: 'hakone_gontazaka.webp', label: { ja: '権太坂・戸塚の壁', zh: '权太坂·户塚上坡', 'zh-Hant': '權太坂・戶塚上坡' } }
    ],
    3: [
      { km: 6.4, art: 'hakone_gontazaka.webp', label: { ja: '遊行寺の坂', zh: '游行寺坡', 'zh-Hant': '遊行寺坡' } },
      { km: 14.4, art: 'hakone_shonan_enoshima.webp', label: { ja: '湘南海岸・江の島', zh: '湘南海岸·江之岛', 'zh-Hant': '湘南海岸・江之島' } }
    ],
    4: [
      { km: 6.4, art: 'hakone_odawara_pines.webp', label: { ja: '大磯・松並木', zh: '大矶·松林道', 'zh-Hant': '大磯・松林道' } },
      { km: 16.2, art: 'hakone_rokugo_bridge.webp', label: { ja: '酒匂橋・小田原', zh: '酒匂桥·小田原', 'zh-Hant': '酒匂橋・小田原' } }
    ],
    5: [
      { km: 4.4, art: 'hakone_kanrei_domon.webp', label: { ja: '箱根湯本・函嶺洞門', zh: '箱根汤本·函岭洞门', 'zh-Hant': '箱根湯本・函嶺洞門' } },
      { km: 8.4, art: 'hakone_ohiradai.webp', label: { ja: '大平台ヘアピン', zh: '大平台发夹弯', 'zh-Hant': '大平台髮夾彎' } },
      { km: 14.4, art: 'hakone_peak_torii.webp', label: { ja: '国道1号最高地点・芦ノ湖', zh: '国道1号最高点·芦之湖', 'zh-Hant': '國道1號最高點・蘆之湖' } }
    ],
    6: [
      { km: 5.0, art: 'hakone_peak_torii.webp', label: { ja: '国道1号最高地点・芦ノ湖', zh: '国道1号最高点·芦之湖', 'zh-Hant': '國道1號最高點・蘆之湖' } },
      { km: 12.0, art: 'hakone_ohiradai.webp', label: { ja: '大平台ヘアピン', zh: '大平台发夹弯', 'zh-Hant': '大平台髮夾彎' } },
      { km: 16.2, art: 'hakone_kanrei_domon.webp', label: { ja: '函嶺洞門・箱根湯本', zh: '函岭洞门·箱根汤本', 'zh-Hant': '函嶺洞門・箱根湯本' } }
    ],
    7: [
      { km: 6.2, art: 'hakone_rokugo_bridge.webp', label: { ja: '酒匂橋・国府津', zh: '酒匂桥·国府津', 'zh-Hant': '酒匂橋・國府津' } },
      { km: 15.6, art: 'hakone_odawara_pines.webp', label: { ja: '大磯・松並木', zh: '大矶·松林道', 'zh-Hant': '大磯・松林道' } }
    ],
    8: [
      { km: 7.4, art: 'hakone_shonan_enoshima.webp', label: { ja: '湘南海岸・茅ヶ崎', zh: '湘南海岸·茅崎', 'zh-Hant': '湘南海岸・茅崎' } },
      { km: 15.6, art: 'hakone_gontazaka.webp', label: { ja: '遊行寺の坂', zh: '游行寺坡', 'zh-Hant': '遊行寺坡' } }
    ],
    9: [
      { km: 7.4, art: 'hakone_gontazaka.webp', label: { ja: '権太坂（下り）', zh: '权太坂（下坡）', 'zh-Hant': '權太坂（下坡）' } },
      { km: 15.2, art: 'nagoya_port.webp', label: { ja: '横浜駅前・港沿い', zh: '横滨站前·港区', 'zh-Hant': '橫濱站前・港區' } }
    ],
    10: [
      { km: 4.8, art: 'hakone_rokugo_bridge.webp', label: { ja: '六郷橋（多摩川）', zh: '六乡桥（多摩川）', 'zh-Hant': '六鄉橋（多摩川）' } },
      { km: 12.6, art: 'overpass_bridge.webp', label: { ja: '新八ツ山橋・品川', zh: '新八山桥·品川', 'zh-Hant': '新八山橋・品川' } },
      { km: 19.2, art: 'hakone_nihonbashi.webp', label: { ja: '日本橋・大手町', zh: '日本桥·大手町', 'zh-Hant': '日本橋・大手町' } }
    ]
  }
};
