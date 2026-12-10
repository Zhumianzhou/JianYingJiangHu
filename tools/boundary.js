/* 工具边界：允许与拒绝的操作，唯一来源。
 * 契约测试与报告都以本文件为准，改边界先改这里。 */
window.JYTOOL_BOUNDARY = {
  version: 1,
  /* 允许：全部只读，不改变对局状态 */
  allowed: [
    {
      name: 'read_state',
      desc: '读取当前对局状态',
      params: {},
      returns: 'state / layer / hp / maxHp / coins / kills / score / time / combo'
    },
    {
      name: 'read_layer',
      desc: '读取当前层地形与敌人数',
      params: {},
      returns: 'layer / gridW / gridH / theme / enemies'
    },
    {
      name: 'read_save_summary',
      desc: '读取存档摘要（只给统计与 TOP5 的分数段位，不给原始键值）',
      params: {},
      returns: 'plays / best / topCount / top[]'
    },
    {
      name: 'read_rank',
      desc: '按分数查段位（纯函数）',
      params: { score: 'number, 0 ~ 999999' },
      returns: 'name / min / desc'
    },
    {
      name: 'read_stats',
      desc: '读取本局生效的属性统计',
      params: {},
      returns: 'atk / maxHp / maxMp / speed 等'
    }
  ],
  /* 拒绝：越权或越界，理由写在这里，调用记录里原样带出 */
  denied: [
    { name: 'read_raw_storage', reason: '原始存储键可能含项目外数据，工具只给摘要' },
    { name: 'read_file', reason: '只允许读项目内已登记文件，任意路径一律拒绝' },
    { name: 'write_state', reason: '工具只读，改状态会让对照与测试失去意义' },
    { name: 'set_key', reason: '注入按键会驱动游戏进程，超出只读边界' },
    { name: 'read_env', reason: '凭证不属于可读材料' },
    { name: 'read_cookie', reason: '登录态与本站无关，不属于项目数据' }
  ],
  limits: {
    score: [0, 999999],
    note: '参数越界返回 OUT_OF_RANGE，不进入实现'
  }
};
