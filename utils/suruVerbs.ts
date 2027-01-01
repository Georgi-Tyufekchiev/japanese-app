/**
 * The verb a する noun makes, for the words the dictionary gives only as nouns (出発 "departure" is 出発します
 * "depart"). Read by hand from each entry's own glosses, for the common ones; a noun not here stays a noun.
 */
const LIST = `
仕事:work 勉強:study 計画:plan 成功:succeed 電話:phone 結婚:marry 出発:depart 試験:test 失敗:fail 旅行:travel 生活:live
努力:make an effort 理解:understand 説明:explain 食事:eat a meal 運転:drive 心配:worry 反対:oppose 料理:cook 出席:attend
質問:ask a question 行動:act 提案:propose 約束:promise 到着:arrive 散歩:take a walk 賛成:agree 満足:be satisfied
利用:use 予定:plan 会議:hold a meeting 研究:research 外出:go out 援助:help 合格:pass 返事:reply 帰宅:go home
忠告:advise 経験:experience 議論:argue 我慢:put up with it 要求:demand 決心:make up one’s mind 準備:prepare
尊敬:respect 滞在:stay 参加:take part 教育:educate 修理:repair 同意:agree 演説:give a speech 運動:exercise
感謝:thank 買い物:shop 遅刻:be late 招待:invite 予約:reserve 読書:read 怪我:get hurt 自慢:boast 期待:expect
説得:persuade 判断:judge 掃除:clean 発見:discover 注文:order 解決:solve 訪問:visit 助言:advise 信頼:trust
後悔:regret 確信:be sure 回復:recover 影響:influence 決定:decide 存在:exist 主張:claim 実行:carry out
延期:postpone 興奮:get excited 提出:hand in 調査:investigate 希望:hope 苦労:have a hard time 非難:criticize
実験:experiment 紹介:introduce 喫煙:smoke 練習:practise 成長:grow 用意:prepare 借金:borrow money 喧嘩:fight
卒業:graduate 中止:cancel 欠席:be absent 信用:trust 軽蔑:look down on 供給:supply 感動:be moved 表現:express
進歩:make progress 無視:ignore 早起き:get up early 発明:invent 否定:deny 実現:make real 一致:match お喋り:chat
変更:change 発表:announce 留学:study abroad 支持:support 許可:allow 歓迎:welcome 増加:increase 想像:imagine
経営:manage 水泳:swim 講義:lecture 完成:complete 競争:compete 評価:rate 入院:go into hospital 退院:leave hospital
貯金:save money 生産:produce 会話:talk 暗記:memorize 離陸:take off 考慮:consider 活動:be active 廃止:abolish
協力:cooperate 流行:be in fashion 相談:consult 自殺:commit suicide 爆発:explode 上昇:rise 発言:speak up
確認:check 意識:be aware 逮捕:arrest 処理:deal with 契約:sign a contract 使用:use 記録:record 優勝:win
翻訳:translate 報告:report 独立:become independent 誤解:misunderstand 記憶:remember 勝利:win 交渉:negotiate
命令:order 警告:warn 解雇:dismiss 達成:achieve 専攻:major in 禁止:forbid 侮辱:insult 合図:signal 禁煙:quit smoking
演奏:play 言い訳:make excuses 予想:expect 計算:calculate 強調:stress 輸入:import 対処:deal with 交換:exchange
指摘:point out 訓練:train 握手:shake hands 同情:sympathize 攻撃:attack 区別:tell apart 夜更かし:stay up late
昇進:be promoted 提供:offer 退職:retire 拒否:refuse 浪費:waste 署名:sign 検査:inspect 批判:criticize
破壊:destroy 失望:be disappointed 保証:guarantee 寄付:donate 入学:get in 駐車:park 出版:publish 抗議:protest
見物:see the sights 離婚:divorce 習得:learn 負傷:get injured 討論:debate 投票:vote 沈黙:stay silent 診察:examine
手術:operate 検討:consider 安心:feel relieved 長生き:live long 伝言:pass on a message 輸出:export 投資:invest
選択:choose 衝突:crash 治療:treat 採用:take on 比較:compare 発音:pronounce 製造:make 指示:instruct 観察:observe
覚悟:be ready 解釈:interpret 汚染:pollute 洗濯:do the laundry 設立:set up 所有:own 休憩:take a break
冒険:have an adventure 改善:improve 販売:sell 反応:react 配達:deliver 通学:go to school 証明:prove 放送:broadcast
就職:get a job 辞職:resign 混乱:be confused 開発:develop 用心:take care 報道:report 納得:be convinced
講演:lecture 記入:fill in 企画:plan 発生:happen 熱中:be absorbed 任命:appoint 投函:post 適用:apply 節約:save
真似:imitate 収穫:harvest 手助け:help 建設:build 帰国:go back to one’s country 制限:limit 上達:improve
購入:buy 勤務:work 連絡:contact 案内:show around 挨拶:greet 遠慮:hold back 寝坊:oversleep 邪魔:get in the way
緊張:feel nervous 注意:be careful 感染:be infected 挑戦:try 応援:cheer on 感想:comment 投稿:post 登録:sign up
更新:update 配信:stream 収録:record 編集:edit 撮影:film 検索:search 保存:save 削除:delete 送信:send 受信:receive
充電:charge 起床:get up 就寝:go to bed 入浴:take a bath 出勤:go to work 退勤:leave work 残業:work overtime
休憩時間:rest 予習:prepare for class 復習:review 受験:take an exam 承知:understand 失礼:excuse myself 暗算:calculate in one’s head
お願い:ask 優先:put first 担当:be in charge 対応:handle 反省:reflect (on it) 感激:be moved 告白:confess
`;

export const SURU_VERBS: ReadonlyMap<string, string> = new Map(
  LIST.trim()
    .split(/\s+(?=[^\x00-\x7f’()]+:)/u)
    .map((entry) => {
      const at = entry.indexOf(':');
      return [entry.slice(0, at), entry.slice(at + 1).trim()] as const;
    }),
);
