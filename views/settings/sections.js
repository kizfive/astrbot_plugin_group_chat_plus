"use strict";

// Schema order is used only within each named group. New unassigned keys go to 其他.
function settingsSections(schema) {
  const keys = Object.keys(schema);
  const assigned = new Set();
  function group(title, ...parts) {
    const fields = [];
    for (const part of parts) {
      const [start, end = start] = part.split("..");
      const first = keys.indexOf(start);
      const last = keys.indexOf(end);
      if (first < 0 || last < first) continue;
      for (const key of keys.slice(first, last + 1)) {
        if (assigned.has(key)) continue;
        assigned.add(key);
        fields.push(key);
      }
    }
    return { title, fields };
  }

  const sections = [
    { label: "读空气", icon: "wave", category: "群聊", tabs: {
      "模型与概率": [
        group("判断模型", "decision_ai_provider_id..decision_ai_fallback_provider_ids"),
        group("触发概率", "initial_probability..probability_duration"),
      ],
      "人格与提示词": [group("决策人格", "decision_ai_include_persona..decision_ai_persona_name"),
        group("决策提示词", "decision_ai_prompt_mode..decision_ai_extra_prompt")],
      "推理设置": [group("决策推理", "enable_decision_ai_reasoning..decision_ai_reasoning_log_mode"),
        group("共用推理标记", "judgment_reasoning_start_marker..judgment_reasoning_end_marker")],
      "拟人模式": [group("沉默与兴趣", "enable_humanize_mode..humanize_interest_boost_probability")],
    }},
    { label: "群聊范围", icon: "users", tabs: {
      "生效范围": [group("群聊设置", "enable_group_chat", "enabled_groups"),
        group("用户黑名单", "enable_user_blacklist..blacklist_user_ids")],
      "管理权限": [group("重置与清理", "plugin_gcp_reset_allowed_user_ids..plugin_gcp_reset_here_allowed_user_ids",
        "gcp_clear_image_cache_allowed_user_ids")],
    }},
    { label: "消息触发", icon: "bolt", tabs: {
      "关键词": [group("关键词", "trigger_keywords..blacklist_keywords")],
      "提及与引用": [group("@ 消息", "enable_ignore_at_others..at_all_probability_boost_value"),
        group("单独 @ 的引用范围", "single_at_message_reply_link_max_messages..single_at_message_reply_link_max_seconds")],
      "戳一戳": [group("触发与回应", "poke_message_mode..poke_after_reply_delay"),
        group("追踪与群组", "enable_poke_trace_prompt..poke_enabled_groups")],
      "指令过滤": [group("指令匹配", "enable_command_filter..command_prefix_match_list")],
      "消息质量": [group("质量评分", "enable_message_quality_scoring..message_quality_question_words"),
        group("表情过滤", "enable_emoji_filter..emoji_decay_min_probability")],
    }},
    { label: "上下文与图片", icon: "layers", tabs: {
      "聊天记录": [group("历史消息", "max_context_messages..custom_storage_max_messages","include_timestamp","include_sender_info"),
        group("转发与欢迎消息","enable_forward_message_parsing..welcome_message_mode")],
      "消息缓存": [group("缓存策略","pending_cache_max_count..idle_cache_flush_delay_seconds","probability_filter_cache_delay")],
      "记忆注入": [group("记忆插件","enable_memory_injection..memory_insertion_timing")],
      "图片理解": [group("图片处理","enable_image_processing..max_images_per_message"),
        group("描述缓存","enable_image_description_cache..image_description_cache_max_entries"),
        group("平台转述","platform_image_caption_max_wait..platform_image_caption_fast_check_count")],
    }},
    { label: "回复生成", icon: "reply", tabs: {
      "回复提示词": [group("正式回复","reply_ai_prompt_mode..reply_ai_extra_prompt"),
        group("工具提醒","enable_tools_reminder..tools_reminder_persona_filter")],
      "等待窗口": [group("追加消息","enable_group_wait_window..group_wait_window_attention_decay_per_msg"),
        group("窗口内的触发方式","group_wait_window_at_mode..group_wait_window_poke_mode")],
      "并发处理": [group("合并与等待","concurrent_mode..smart_concurrent_claim_delay","concurrent_wait_max_loops..concurrent_wait_interval")],
      "内容过滤": [group("输出与保存","enable_output_content_filter..save_content_filter_rules"),
        group("重复回复","enable_duplicate_filter..duplicate_filter_time_limit")],
      "打字模拟": [group("输入速度","enable_typing_simulator..typing_delay_timeout_warning"),
        group("错别字","enable_typo_generator..typo_max_count")],
    }},
    { label: "频率与时段", icon: "clock", category: "互动策略", tabs: {
      "频率调整": [group("动态频率","enable_frequency_adjuster..frequency_max_probability")],
      "频率判断": [group("频率分析模型设置","frequency_ai_include_persona..frequency_ai_reasoning_log_mode")],
      "回复密度": [group("发言密度","enable_reply_density_limit..reply_density_ai_hint"),
        group("概率限制","enable_probability_hard_limit..probability_max_limit")],
      "分时概率": [group("普通回复","enable_dynamic_reply_probability..reply_time_use_smooth_curve")],
    }},
    { label: "注意力与情绪", icon: "focus", tabs: {
      "注意力": [group("注意力变化","enable_attention_mechanism..emotion_boost_step"),
        group("注意力扩散","enable_attention_spillover..attention_spillover_min_trigger")],
      "情绪": [group("情绪追踪","enable_mood_system..mood_cleanup_interval"),
        group("情感识别","enable_attention_emotion_detection..attention_negative_emotion_decrease")],
      "冷却": [group("注意力冷却","enable_attention_cooldown..pending_cooldown_same_user_probability_floor")],
      "对话疲劳": [group("疲劳与收尾","enable_conversation_fatigue..fatigue_closing_probability")],
    }},
    { label: "主动对话", icon: "chat", tabs: {
      "触发条件": [group("启用范围","enable_proactive_chat","proactive_enabled_groups","enable_proactive_at_conversion"),
        group("活跃度与概率","proactive_silence_threshold..proactive_user_activity_window")],
      "时段": [group("安静时段","proactive_enable_quiet_time..proactive_transition_minutes"),
        group("分时概率","enable_dynamic_proactive_probability..proactive_time_use_smooth_curve")],
      "预判断": [group("主动对话预判断","enable_proactive_ai_judge..proactive_ai_reasoning_log_mode")],
      "提示词": [group("主动发言","proactive_prompt..proactive_generation_timeout_warning","proactive_reply_context_prompt")],
      "关注对象": [group("主动对话注意力","proactive_use_attention..proactive_temp_boost_duration")],
      "互动评分": [group("自适应评分","enable_adaptive_proactive..interaction_score_max")],
      "冷场处理": [group("失败与冷却","proactive_max_consecutive_failures..proactive_cooldown_duration"),
        group("抱怨机制","enable_complaint_system..complaint_max_accumulation")],
    }},
    { label: "私信", icon: "mail", category: "其他", tabs: {
      "私信范围": [group("私信与用户","enable_private_chat..private_user_filter_list","private_include_timestamp","private_include_sender_info")],
      "消息聚合": [group("合并消息","private_enable_message_aggregator..private_aggregator_filter_list")],
      "图片": [group("图片处理","private_enable_image_processing..private_gcp_clear_image_cache_filter_list")],
      "指令": [group("指令过滤","private_enable_command_filter..private_command_prefix_match_list")],
    }},
    { label: "系统设置", icon: "settings", tabs: {
      "运行与日志": [group("运行模式","desktop_mode","enable_debug_log","private_chat_enable_debug_log"),
        group("超时与提醒","decision_ai_timeout","reply_timeout_warning_threshold..reply_generation_timeout_warning")],
      "独立面板": [group("独立 Web 服务","enable_web_panel..web_panel_host"),
        group("日志清理","web_panel_log_auto_clean..web_panel_log_clean_interval_hours"),
        group("连接检测","web_panel_heartbeat_visible_interval_seconds..web_panel_heartbeat_retry_max_seconds")],
      "访问控制": [group("IP 与代理","web_panel_ip_mode..web_panel_ip_bind_check"),
        group("请求频率","web_panel_anti_spider..web_panel_authenticated_rate_limit"),
        group("登录保护","web_panel_brute_force_window..web_panel_brute_force_ban_duration")],
    }},
  ];
  const extra = keys.filter(key => !assigned.has(key));
  if (extra.length) sections.at(-1).tabs["其他"] = [group("其他设置", ...extra)];
  return sections;
}
