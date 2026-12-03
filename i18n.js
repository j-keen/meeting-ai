// i18n.js - Internationalization module

const translations = {
  en: {
    // Header
    'header.timer': '00:00:00',
    'header.theme_tooltip': 'Toggle theme (Ctrl+T)',
    'header.theme_dark': 'Dark',
    'header.theme_light': 'Light',
    'header.history': 'History',
    'header.settings': 'Settings',
    'header.history_tooltip': 'Meeting history',
    'header.settings_tooltip': 'Settings',
    'header.more': 'More',
    // Accessibility (dialogs, icon-only controls)
    'a11y.close': 'Close',
    'a11y.dialog': 'Dialog',
    'a11y.resize_panels': 'Resize panels',
    'a11y.chat_model': 'Chat AI model',
    'a11y.attach_file': 'Attach file (.txt/.md, etc.)',

    // Transcript panel
    'panel.transcript': 'Transcript',
    'panel.highlights': 'Highlights',
    'panel.correct': 'Correct',
    'panel.import': 'Transcript Import',
    'panel.export': 'Transcript Export',
    'transcript.empty': 'Start recording to see the transcript here.',
    'transcript.empty_hint': 'Press the record button or Ctrl+R to begin.',
    'transcript.bookmark_tooltip': 'Bookmark (Ctrl+B)',
    'transcript.edit_tooltip': 'Edit',
    'transcript.delete_tooltip': 'Delete',

    // AI panel
    'panel.ai': 'AI Analysis',
    'panel.analyze': 'Analyze Now',
    'panel.analysis_history': 'History',
    'panel.analysis_style': 'Analysis Style',
    'panel.prompt_settings': 'AI Analysis Settings',
    'analysis_edit.hint': 'Editing analysis (Ctrl+S to save, Esc to cancel)',
    'analysis_edit.save': 'Save',
    'analysis_edit.cancel': 'Cancel',
    'block_edit.edit': 'Edit this block',
    'block_edit.hint': 'Ctrl+S save · Esc cancel',
    'block_edit.done': 'Save',
    'block_edit.cancel': 'Cancel',
    'block_memo.placeholder': 'Leave a note for the next analysis...',
    'block_memo.save': 'Save memo',
    'block_memo.cancel': 'Cancel',
    'block_memo.remove': 'Remove memo',
    'ai.empty': 'AI analysis results will appear here.',
    'ai.empty_hint': 'Analysis runs automatically during recording.',
    'ai.waiting': 'Please wait...',
    'ai.waiting_hint': 'Auto-analyzes every {n}s during recording.',
    'ai.waiting_hint_chars': 'Auto-analyzes every {n} characters during recording.',

    // Bottom bar
    'record.label': 'Start Recording',
    'record.stop': 'STOP',
    'record.meeting_active': 'Pause',
    'record.paused': 'Resume',
    'record.status_recording': 'Recording...',
    'record.status_paused': 'Paused',
    'record.live_recording': 'Recording',
    'record.live_paused': 'Paused',
    'record.live_aria': 'Recording status',
    'record.status_stopped': 'Stopped',
    'record.status_ended': 'Meeting ended - Continue recording or start a new session',
    'session.resumed': 'Recording resumed',
    'meeting.end_short': 'End Meeting',
    'bottom.more_controls': 'More controls',
    'stt.engine_label': 'Web Speech',
    'stt.unsupported': 'Web Speech API is not supported. Please use Chrome or Edge.',
    'stt.mic_permission_denied': 'Microphone permission denied. Please allow microphone access.',
    'stt.no_mic_input': 'No microphone input detected. Please check your microphone.',
    'stt.restart_failed': 'Speech recognition stopped unexpectedly. Please restart recording.',
    'stt.network_timeout': 'Cannot connect to speech recognition server. Please check your network.',
    'stt.connection_failed': 'Speech recognition lost its connection. Retrying automatically — please check your network.',
    'stt.reconnecting': 'Reconnecting STT…',
    'stt.recover_mic_hint': 'Microphone access was interrupted. Tap Retry to resume speech recognition.',
    'stt.recover_net_hint': 'Network connection dropped. Check Wi-Fi/LTE or tap Retry.',
    'stt.retry_now': 'Retry now',
    'stt.deepgram_key_missing': 'Deepgram API key not configured. Falling back to Web Speech.',
    'stt.fallback_webspeech': 'Switching to Web Speech API.',
    'stt.mic_permission_denied_detail': 'Microphone permission denied. Tap the lock icon in the address bar → Site settings → Allow Microphone, then reload the page.',
    'stt.mic_not_found': 'No microphone found. Please connect a microphone and try again.',
    'stt.kb_placeholder': 'Tap the mic on your keyboard and speak…',
    'stt.kb_send': 'Add',
    'stt.kb_hint': 'Use your keyboard microphone to dictate, then tap Add.',
    'stt.switch_to_keyboard': 'Speech recognition keeps failing. Switch to keyboard voice input?',
    'stt.switch_to_keyboard_action': 'Switch',
    'stt.on_device_active': 'On-device recognition active',
    'stt.high_accuracy': 'High-accuracy STT',
    'stt.high_accuracy_hint': 'Switch to OpenAI real-time transcription (~$0.003/min)',
    'stt.whisper_loading': 'Loading Whisper model…',
    'stt.whisper_transcribing': 'Transcribing…',
    'privacy.badge': 'Private',
    'privacy.tooltip': 'All data stays local. AI analysis via Vertex AI (not used for training).',
    'privacy.proxy_hint': 'Cloud AI active — API key not required. Your data is never used for AI training.',
    'memo.placeholder.0': 'Corrections, memos, opinions auto-reflected in AI! (Ctrl+M)',
    'memo.add': 'Add',
    'meeting.end': 'End Meeting',
    'meeting.resume': 'Continue recording',
    'meeting.export': 'Export',
    'meeting.new': 'New Session',

    // Settings
    'settings.title': 'Settings',
    'settings.api_keys': 'API Keys',
    'settings.gemini_key': 'Gemini API key — for Gemini analysis',
    'settings.gemini_placeholder': 'Enter API key',
    'settings.gemini_key_hint': 'Stored unencrypted in this browser only. Used when the server proxy is unavailable or rate-limited.',
    'settings.gemini_key_mode': 'Gemini key mode',
    'settings.gemini_key_mode_proxy': 'Server proxy only',
    'settings.gemini_key_mode_fallback': 'Proxy first, personal key as fallback',
    'settings.gemini_key_mode_direct': 'Personal key only',
    'settings.gemini_key_test': 'Test key',
    'settings.gemini_key_ok': 'Key works',
    'settings.gemini_key_invalid': 'Key rejected',
    'settings.ai_provider': 'AI provider',
    'settings.ai_provider_hint': 'Gemini works out of the box or with your own Gemini key; OpenAI needs your OpenAI key (or one provided by the server).',
    'settings.ai_provider_gemini': 'Google Gemini',
    'settings.ai_provider_openai': 'OpenAI (GPT)',
    'settings.openai_key': 'OpenAI API key — for GPT analysis and high-accuracy STT',
    'settings.openai_key_hint': 'Required for high-accuracy STT (starts with sk-). Stored unencrypted in this browser only.',
    'status.title': 'Speech recognition & AI',
    'status.refresh': 'Refresh',
    'status.chip_hint': 'Tap to check speech recognition and AI',
    'status.stt_title': 'Speech-to-text (STT)',
    'status.ai_title': 'AI analysis',
    'status.keys_title': 'API keys',
    'status.live': 'live',
    'status.engine': 'Engine',
    'status.model': 'Model',
    'status.auth': 'Key / access',
    'status.provider': 'Provider',
    'status.engine_cloud': 'Cloud high-accuracy (OpenAI Realtime)',
    'status.engine_whisper': 'Local Whisper (in browser)',
    'status.engine_webspeech': 'Browser built-in (Web Speech)',
    'status.engine_webspeech_local': 'Browser built-in, on-device',
    'status.engine_keyboard': 'Keyboard voice input',
    'status.engine_native': 'Native app recognizer',
    'status.model_browser': 'Google / OS recognizer (free)',
    'status.model_keyboard': 'Phone keyboard dictation (free)',
    'status.model_native': 'Device recognizer (free)',
    'status.auth_personal': 'Your personal key (from settings)',
    'status.auth_server': 'Server key (Vercel)',
    'status.auth_none': 'No key available',
    'status.auth_local': 'Runs locally, no key',
    'status.auth_free': 'Free, no key',
    'status.tier_light': 'Light',
    'status.tier_standard': 'Standard',
    'status.tier_heavy': 'Heavy (your pick)',
    'status.task_correction': 'correction', 'status.task_title': 'titles', 'status.task_metadata': 'metadata', 'status.task_tags': 'tags',
    'status.task_ocr': 'card OCR', 'status.task_refine': 'refine', 'status.task_prep': 'prep', 'status.task_prompt_adjuster': 'prompt tweaks',
    'status.task_chat': 'chat', 'status.task_analysis': 'live analysis', 'status.task_compare': 'compare', 'status.task_prompt_builder': 'prompt builder',
    'status.task_deep_setup': 'deep setup', 'status.task_minutes': 'minutes', 'status.task_docs': 'documents',
    'status.key_gemini': 'Gemini key (Gemini analysis)',
    'status.key_openai': 'OpenAI key (GPT analysis + cloud STT)',
    'status.key_server': 'Server OpenAI key for cloud STT',
    'status.key_set': 'set',
    'status.key_missing': 'not set',
    'status.keys_note': 'High-accuracy speech recognition needs an OpenAI key. Enter it below under "API key".',
    'status.problem_cloud_no_key': 'No OpenAI key yet — add one below under "API key" to use high-accuracy speech recognition.',
    'status.problem_whisper_not_downloaded': 'Whisper model not downloaded yet (Settings → Local Whisper).',
    'status.problem_ai_no_key': 'AI is not available: the server has no AI key configured.',
    'ai.refused': 'The AI declined this request (safety filter). Try rephrasing it.',
    'status.ai_key_hint': 'Check the deployment settings.',
    'status.open_settings': 'Open settings',
    'status.close': 'Close',
    'status.advanced_info': 'Advanced info',
    'status.summary_stt': 'Speech recognition: {label}',
    'status.summary_ai': 'AI: {provider}',
    'status.summary_keys': 'API key: {keys}',
    'status.summary_key_server': 'Provided by server',
    'status.summary_key_personal': 'Personal key set',
    'status.summary_key_missing': 'Key needed',
    'status.summary_key_none_needed': 'Not needed (free)',
    'status.chip_checking': 'Checking…',
    'status.chip_ready': 'Speech recognition ready',
    'status.chip_live': 'Speech recognition connected',
    'status.chip_problem': 'Speech recognition problem',
    'status.summary_checking': 'Checking the connection…',
    'status.summary_ok': 'Speech recognition and AI both run on OpenAI through the server. All good.',
    'status.summary_problem': 'Something needs attention:',
    'status.problem_stt_fallback': 'Cloud speech recognition is unavailable (no server OpenAI key), so the browser\'s built-in recognizer is used instead.',
    'status.problem_stt_blocked': 'High-accuracy speech recognition is off: the OpenAI account has no credit left or keeps failing. Another recognizer is used meanwhile. Reload the page after the account is topped up.',
    'stt.cloud_no_key': 'Speech recognition is not available: the server has no OpenAI key configured.',
    'stt.cloud_quota': 'High-accuracy speech recognition is unavailable: the OpenAI account has no credit left. Switching to another recognizer so the transcript keeps going.',
    'stt.cloud_failing': 'High-accuracy speech recognition keeps failing ({message}). Switching to another recognizer so the transcript keeps going.',
    // Android app (native background recorder)
    'android.battery_prompt': 'To keep recording while the screen is off, let Meeting AI run without battery optimization. Some phones (e.g. Samsung) otherwise stop background recording after a while.',
    'android.battery_allow': 'Allow',
    'android.service_denied': 'Could not start background recording. Open the app and try again.',
    'android.mic_busy': 'Another app is using the microphone. Recording continues once it is free.',
    'android.service_gap': 'The phone stopped background recording for a while (battery saving). Recording continues now; part of the meeting may be missing.',
    'stt.cloud_rate_limited': 'High-accuracy STT: too many sessions from this network. Try again in a while.',
    'stt.cloud_mic_unavailable': 'High-accuracy STT: microphone unavailable ({reason}).',
    'stt.cloud_error': 'High-accuracy STT: {message}',
    'settings.openai_key_test': 'Test key',
    'settings.openai_key_ok': 'Key works',
    'settings.openai_key_invalid': 'Key rejected',
    'settings.model_tiers_hint': 'Light tasks (correction, titles, chat) use the light model; live analysis uses the standard model; only meeting minutes and documents use the model you pick here.',
    'settings.stt': 'STT Settings',
    'settings.language': 'Language',
    'settings.lang_ko': 'Korean',
    'settings.lang_en': 'English',
    'settings.lang_ja': 'Japanese',
    'settings.lang_zh': 'Chinese',
    'settings.ai_analysis': 'AI Analysis',
    'settings.analysis_interval': 'Analysis Interval:',
    'settings.token_strategy': 'Token Strategy',
    'settings.strategy_smart': 'Smart (Summary + Recent)',
    'settings.strategy_full': 'Full Transcript',
    'settings.recent_minutes': 'Recent Minutes:',
    'settings.meeting_type': 'Meeting Type',
    'settings.preset_copilot': 'Conversation Coach',
    'settings.preset_minutes': 'Meeting Minutes',
    'settings.preset_learning': 'Lecture Notes',
    'settings.preset_copilot_desc': 'Tells you what to say right now',
    'settings.preset_minutes_desc': 'Organizes decisions & action items',
    'settings.preset_learning_desc': 'Captures key concepts & review points',
    'settings.preset_copilot_fit': 'Client meetings, sales calls, consulting',
    'settings.preset_minutes_fit': 'Team meetings, weekly syncs, kickoffs',
    'settings.preset_learning_fit': 'Lectures, seminars, mentoring sessions',
    'settings.preset_custom': 'Custom',
    'settings.meeting_context': 'Meeting Context',
    'settings.context_placeholder': 'Describe the meeting context, goals, participants...',
    'settings.analysis_prompt': 'Analysis Prompt',
    'settings.prompt_placeholder': 'Custom analysis prompt...',
    'settings.reset_prompt': 'Reset to Default',
    'settings.preset_section': 'Analysis Presets',
    'settings.preset_section_hint': 'Choose how AI analyzes your conversations',
    'settings.custom_presets': 'Custom Presets',
    'settings.custom_types': 'Custom',
    'settings.custom_type_delete': 'Delete',
    'settings.custom_presets_empty': 'No custom presets yet. Create one with AI!',
    'settings.add_custom_preset': '+ New Preset',
    'settings.custom_preset_delete_confirm': 'Delete this custom preset?',
    'settings.custom_preset_deleted': 'Custom preset deleted!',
    'settings.preset_detail': 'Preset Details',
    'settings.preset_analysis_prompt': 'Analysis Prompt',
    'settings.preset_chat_prompt': 'Chat System Prompt',
    'settings.preset_save_changes': 'Save Changes',
    'settings.preset_changes_saved': 'Preset changes saved!',
    'settings.chat_prompt': 'Chat System Prompt',
    'settings.chat_prompt_placeholder': 'Custom chat system prompt...',
    'settings.reset_chat_prompt': 'Reset to Default',
    'settings.correction_dict': 'Correction Dictionary',
    'settings.correction_dict_hint': 'Corrections from your transcript edits are saved here and used by AI auto-correction.',
    'settings.correction_original': 'Original (STT)',
    'settings.correction_corrected': 'Corrected',
    'settings.correction_dict_open': 'Open Correction Dictionary',
    'settings.correction_dict_search': 'Search corrections...',
    'settings.correction_dict_export': 'Export',
    'settings.correction_dict_import': 'Import',
    'settings.correction_dict_imported': 'Imported {count} entries',
    'settings.correction_dict_import_error': 'Invalid file format',
    'settings.correction_dict_empty_export': 'No entries to export',
    'settings.ui_language': 'UI Language',
    'settings.ui_language_hint': 'Language shown in menus and buttons',
    'settings.ui_lang_auto': 'Auto (Browser)',
    'settings.ui_lang_en': 'English',
    'settings.ui_lang_ko': 'Korean',
    'settings.stt_hint': 'Converts your speech to text',
    'settings.stt_language_hint': 'Language spoken in the meeting',
    'settings.stt_engine': 'STT engine',
    'settings.stt_engine_hint': 'Auto picks the best available option. Browser uses Web Speech in this tab. Keyboard voice input uses your phone\'s built-in dictation.',
    'settings.stt_engine_auto': 'Auto',
    'settings.stt_engine_webspeech': 'Browser (Web Speech)',
    'settings.stt_engine_keyboard': 'Keyboard voice input (phone\'s own STT)',
    'settings.stt_engine_cloud': 'Cloud high-accuracy (OpenAI)',
    'settings.stt_engine_whisper': 'Local Whisper (in-browser)',
    'settings.stt_on_device': 'Prefer on-device recognition',
    'settings.cloud_stt_model': 'Cloud STT model',
    'settings.cloud_stt_model_mini': 'Standard (~$0.003/min)',
    'settings.cloud_stt_model_full': 'High-accuracy (~$0.006/min)',
    'settings.cloud_stt_hint': 'OpenAI real-time transcription. Uses your OpenAI key from settings (or one provided by the server). A 1-hour meeting costs roughly $0.18-0.36.',
    'settings.whisper_model': 'Whisper model',
    'settings.whisper_download': 'Download model',
    'settings.whisper_delete': 'Delete',
    'settings.whisper_installed': 'Downloaded',
    'settings.whisper_not_installed': 'Not installed',
    'settings.whisper_unsupported': 'This browser is not supported',
    'settings.whisper_hint': 'A local model that runs in your browser. Once downloaded it works offline and your voice never leaves your device. Recommended for desktop.',
    'settings.keep_awake': 'Keep screen awake while recording',
    'settings.keep_awake_hint': 'Prevents the screen from turning off during a recording session.',
    'settings.ai_language': 'AI Analysis Language',
    'settings.ai_language_hint': 'Language AI writes analysis results in',
    'settings.ai_lang_auto': 'Auto (Browser)',
    'settings.ai_lang_en': 'English',
    'settings.ai_lang_ko': 'Korean',
    'settings.analysis_prompt_hint': 'Instructions sent to AI for analysis',
    'settings.prompt_preset_hint': 'Pre-made instruction templates',
    'settings.chat_prompt_hint': 'Defines AI chat\'s role and behavior',
    'settings.chat_presets_hint': 'Quick question buttons shown in chat',
    'settings.contacts_hint': 'People you can select as meeting participants',
    'settings.locations_hint': 'Places available for meeting location',
    'settings.location_name_required': 'Enter a location name first',
    'settings.location_freq_suffix': 'x',
    'settings.location_edit_name': 'Edit location name:',
    'settings.location_edit_memo': 'Edit memo:',
    'settings.location_add_memo': 'Add memo...',
    'settings.placeholder_location_memo': 'Memo (optional)',
    'settings.search_locations': 'Search locations...',
    'settings.no_search_results': 'No results found',
    'settings.click_to_edit': 'Click to edit',
    'settings.categories_hint': 'Tags used to classify meetings',
    'settings.correction_dict_section_hint': 'Auto-corrects speech recognition errors',

    // Context popup
    'context.edit_text': 'Edit Text',
    'context.bookmark': 'Toggle Bookmark',
    'context.delete': 'Delete',

    // Export modal
    'export.title': 'Transcript Export',
    'export.txt_title': 'Plain Text (.txt)',
    'export.txt_desc': 'Clean transcript only.\nGood for summaries or documents.',
    'export.srt_title': 'Subtitle (.srt)',
    'export.srt_desc': 'Includes timecodes.\nGood for video editing or captions.',
    'export.txt': 'Transcript',
    'export.srt': 'Subtitle',
    'export.clipboard': 'Copy',
    'export.copied': 'Copied to clipboard!',
    'export.copy_fail': 'Failed to copy',
    'export.generating': 'Generating...',

    // History modal
    'history.title': 'Meeting History',
    'history.search': 'Title, location, transcript, summary, chat, tags...',
    'history.view': 'View',
    'history.export': 'Export',
    'history.delete': 'Delete',
    'history.no_meetings': 'No meetings found.',
    'history.empty_title': 'No meetings yet',
    'history.empty_desc': 'Start a session and it will show up here automatically once you finish recording.',
    'history.empty_cta': 'Start a new session',
    'history.untitled': 'Untitled Meeting',
    'history.interrupted': 'Interrupted',
    'history.load': 'Load',

    // Loaded meeting
    'loaded.banner': 'Loaded: {title}',
    'loaded.save_title': 'Save Changes?',
    'loaded.save_desc': 'This meeting has been modified. How would you like to proceed?',
    'loaded.overwrite': 'Overwrite Original',
    'loaded.save_copy': 'Save as Copy',
    'loaded.discard': 'Discard Changes',
    'loaded.no_changes': 'No changes detected. Closing.',
    'loaded.recording_block': 'Cannot record while a past meeting is loaded. Close the loaded meeting first.',
    'loaded.saved': 'Changes saved.',
    'loaded.saved_copy': 'Saved as a new copy.',
    'loaded.discarded': 'Changes discarded.',
    'loaded.resume_recording': '▶ Resume Recording',
    'loaded.resume_confirm': 'Continue recording from this meeting? New audio will be appended to the existing transcript.',
    'loaded.resume_confirm_yes': 'Resume Recording',
    'loaded.resumed': 'Resuming recording from loaded meeting.',

    // Analysis history modal
    'analysis_history.title': 'Analysis History',
    'analysis_history.empty': 'No analysis history yet.',
    'analysis_history.initial': 'Initial Analysis',
    'analysis_history.add_memo': 'Add memo...',
    'analysis_history.memo_placeholder': 'Write a memo for this analysis...',
    'analysis_history.view_detail': 'View Details',

    // Highlights modal
    'highlights.title': 'Inbox',
    'highlights.all': 'All',
    'highlights.bookmarks': 'Bookmarks',
    'highlights.memos': 'Memos',
    'highlights.empty': 'No items in your inbox yet.',
    'highlights.empty_guide': 'Press Ctrl+B to bookmark important moments, or Ctrl+M to add a memo.',
    'highlights.view_all': 'View all',
    'highlights.jump': 'Jump to line',
    'highlights.search_placeholder': 'Search inbox...',
    'highlights.item_count': '{n} items',
    'highlights.no_results': 'No results',

    // Meeting viewer
    'viewer.title': 'Meeting Details',
    'viewer.no_analysis': 'No analysis data.',
    'viewer.no_chat': 'No chat history.',
    'viewer.meta_date': 'Date',
    'viewer.meta_duration': 'Duration',
    'viewer.meta_type': 'Type',
    'viewer.meta_location': 'Location',
    'viewer.meta_context': 'Context',
    'viewer.meta_tags': 'Tags',
    'viewer.chat_title': 'AI Chat',
    'viewer.memo_badge': 'MEMO',
    'viewer.load': 'Load',
    'viewer.reanalyze': 'Re-analyze',
    'viewer.reanalyzing': 'Analyzing...',
    'viewer.reanalysis_done': 'Re-analysis complete!',
    'viewer.back_to_list': '← Back to list',
    'viewer.load_hint': 'Edit by loading',
    'viewer.load_confirm': 'Loading will replace the current meeting. Continue?',
    'viewer.prev': 'Previous meeting',
    'viewer.next': 'Next meeting',
    'history.add_tag': '+ tag',
    'history.enter_tag': 'Enter tag:',

    // AI cards
    'card.summary': 'Summary',
    'card.context': 'Current Context',
    'card.openQuestions': 'Open Questions',
    'card.actionItems': 'Action Items',
    'card.suggestions': 'AI Suggestions',
    'card.no_items': 'No items yet.',
    'card.no_data': 'No data yet.',
    'card.expand': 'Expand',
    'card.toggle': 'Toggle',

    // Toast / messages
    'toast.no_api_key': 'Gemini API key not set. Go to Settings.',
    'toast.no_transcript': 'No transcript to analyze.',
    'toast.meeting_saved': 'Meeting saved.',
    'toast.generating_final_minutes': 'Generating final meeting minutes...',
    'toast.final_minutes_done': 'Final meeting minutes generated.',
    'toast.final_minutes_fail': 'Failed to generate final minutes: ',
    'toast.meeting_deleted': 'Moved to trash.',
    'toast.line_deleted': 'Line deleted.',
    'toast.memo_deleted': 'Memo deleted.',
    'toast.storage_high': 'Storage usage is high. Consider deleting old meetings.',
    'toast.storage_usage': 'Storage usage: {pct}%. Consider cleaning up.',
    'toast.record_fail': 'Failed to start recording: ',
    'toast.analysis_fail': 'Analysis failed: ',
    'toast.rate_limit': 'API request limit exceeded. Please wait a moment and try again.',
    'toast.slack_sent': 'Sent to Slack!',
    'toast.slack_fail': 'Failed to send to Slack: ',
    'toast.slack_no_url': 'Slack webhook URL not set.',
    'toast.correcting': 'AI correcting transcript...',
    'toast.correction_done': 'Correction complete.',
    'toast.meeting_resumed': 'Meeting resumed.',
    'confirm.delete_meeting': 'Delete this meeting?',

    // Trash
    'trash.undo': 'Undo',
    'trash.title': 'Trash',
    'trash.empty': 'Trash is empty.',
    'trash.restore': 'Restore',
    'trash.permanent_delete': 'Delete permanently',
    'trash.confirm_permanent': 'Permanently delete this meeting? This cannot be undone.',
    'trash.restored': 'Meeting restored.',
    'trash.permanently_deleted': 'Meeting permanently deleted.',
    'trash.deleted_at': 'Deleted {time}',
    'trash.select_all': 'Select all',
    'trash.restore_selected': 'Restore {n} selected',
    'trash.selected_count': '{n} selected',

    // Markdown export
    'md.meeting_notes': '# Meeting Notes',
    'md.date': 'Date',
    'md.duration': 'Duration',
    'md.participants': 'Participants',
    'md.transcript': '## Transcript',
    'md.memos': '## Memos',
    'md.summary': '## Summary',
    'md.action_items': '## Action Items',
    'md.open_questions': '## Open Questions',
    'md.suggestions': '## Suggestions',
    'md.meeting_summary': '# Meeting Summary',
    'md.context': '## Context',
    'md.highlights_title': '# Inbox',
    'md.bookmarks': '## Bookmarks',
    'md.no_analysis': '# No analysis available',

    // Chat panel
    'panel.chat': 'AI Chat',
    'chat.placeholder': 'Ask AI about this meeting...',
    'chat.send': 'Send',
    'chat.empty': 'Ask AI about the meeting, add insights, or request analysis.',
    'chat.error': 'Chat error',
    'chat.file_attached': 'File attached: {name}',
    'chat.context_added': 'Context added to analysis.',
    'chat.memo_added': 'Memo added.',
    'chat.rerunning_analysis': 'Re-running analysis with updated context...',
    'chat.rerun_queued': 'An analysis is in progress; it will run again with the updated context right after.',
    'toast.analysis_queued': 'Analysis in progress — it will run again right after.',
    'chat.waiting_hint': 'Ask questions about the meeting in progress.',
    'chat.regenerate': 'Regenerate',
    'chat.edit': 'Edit',
    'chat.file_unsupported': 'Unsupported file type. Please attach text files (.txt, .md, .json, etc.)',
    'chat.faq_btn': 'Prompts',
    'chat.faq_search_placeholder': 'Search prompts...',
    'chat.faq_add_placeholder': 'Add new prompt...',
    'chat.faq_empty': 'No saved prompts yet.',
    'chat.faq_no_match': 'No matching prompts.',
    'chat.faq_save': 'Save',
    'chat.suggestion_1': 'Summarize the discussion so far',
    'chat.suggestion_2': 'List action items',
    'chat.suggestion_3': 'What are the key decisions?',
    // Lecture/learning sessions (meetingPreset 'learning') get student-oriented chips
    'chat.suggestion_learning_1': 'Re-explain the concept just covered in simple terms',
    'chat.suggestion_learning_2': 'Give me an example for this part',
    'chat.suggestion_learning_3': 'What here is likely to be on the exam?',
    'chat.suggestion_learning_4': 'Suggest questions to ask the professor',

    // Settings tabs
    'settings.tab_general': 'General',
    'settings.tab_analysis': 'Analysis',
    'settings.trigger_title': 'Live analysis trigger',
    'settings.trigger_auto': 'Analyze automatically while recording',
    'settings.trigger_chars': 'Run an analysis every N new characters',
    'settings.trigger_unit': 'chars',
    'chat.answer_after_tool': 'The tool has been applied. Now answer my previous question directly, in text.',
    'settings.trigger_hint': 'Also needs at least 5 new transcript lines. If nothing triggered for 10 minutes and 3+ lines arrived, it runs anyway. Smaller = more frequent and more API cost. Each run sends the full transcript plus the previous analysis.',
    'settings.tab_chat': 'Chat',
    'settings.tab_account': 'Account',

    // Strategy descriptions
    'strategy.smart_desc': 'Previous summary + recent N minutes. Best for long meetings. Uses fewer tokens.',
    'strategy.full_desc': 'Sends entire transcript. Most accurate but uses more tokens.',

    // History filters
    'history.filter_all': 'All Types',
    'history.filter_date_from': 'From date',
    'history.filter_date_to': 'To date',

    // Context sources
    'context.direct': 'Direct Input',
    'context.previous': 'Previous Meeting',
    'context.file': 'File (.txt/.md)',

    // Preset editing
    'preset.edit': 'Edit prompt',
    'preset.save': 'Save as Preset',
    'preset.reset': 'Reset',
    'preset.name_prompt': 'Enter preset name:',

    // Prompt presets
    'settings.prompt_preset': 'Prompt Preset',
    'settings.prompt_preset_select': 'Select a preset...',


    // Meeting prep
    'prep.title': 'Meeting Prep',
    'prep.wizard_type': 'Type',
    'prep.wizard_agenda': 'Agenda',
    'prep.wizard_attendees': 'Attendees',
    'prep.wizard_reference': 'Reference',
    'prep.wizard_files': 'Files',
    'prep.btn_next': 'Next \u2192',
    'prep.btn_back': '\u2190 Back',
    'prep.participant_hint': 'Name/Title then space (e.g. John/Manager)',
    'prep.file_guide': 'Attach reference docs, materials, or previous session notes.',
    'prep.step_type': 'What\'s the situation?',
    'prep.step_agenda': 'What\'s on the agenda today?',
    'prep.step_time': 'How long will this session be?',
    'prep.step_attendees': 'Who\'s attending?',
    'prep.step_prompt': 'Any special instructions for AI analysis?',
    'prep.step_standby': 'Session setup complete!',
    'prep.type_copilot': 'Conversation Coach',
    'prep.type_minutes': 'Meeting Minutes',
    'prep.type_learning': 'Lecture Notes',
    'prep.skip': 'Skip',
    'prep.use_default': 'Use Default',
    'prep.edit_prompt': 'Edit',
    'prep.no_limit': 'No limit',
    'prep.minutes': '{n} min',
    'prep.start_meeting': 'Start Session',
    'prep.save_preset': 'Save as Preset',
    'prep.edit_settings': 'Edit Settings',
    'prep.add_memo': 'Add Memo',
    'prep.summary_type': 'Type',
    'prep.summary_agenda': 'Agenda',
    'prep.summary_time': 'Time',
    'prep.summary_attendees': 'Attendees',
    'prep.summary_prompt': 'AI Prompt',
    'prep.preset_name': 'Enter preset name:',
    'prep.preset_saved': 'Preset saved!',
    'prep.load_preset': 'Load Preset',
    'prep.or_type': 'Or type your own...',
    'prep.type_names': 'Type names separated by commas...',
    'prep.confirm_attendees': 'Confirm',
    'prep.form_title': 'Listen Prep',
    'prep.agenda_placeholder': 'What topics will be discussed?',
    'prep.reference_meeting': 'Reference Session',
    'prep.files_label': 'Files',
    'prep.file_drop_hint': 'Drop files here or click to browse',
    'prep.notes_label': 'Notes',
    'prep.notes_placeholder': 'Additional notes or instructions for AI...',
    'prep.save_for_later': 'Save for Later',
    'prep.save_to_contacts': 'Save to People',
    'prep.scan_card': 'Scan',
    'prep.scanning': 'Scanning...',
    'prep.scan_failed': 'Card scan failed',
    'prep.card_saved': 'Person saved!',
    'prep.prepared_meeting': 'Prepared Session',
    'prep.n_participants': '{n} participants',
    'prep.prepared_saved': 'Session saved for later!',
    'prep.camera_permission': 'Camera permission required',
    'prep.select_preset': 'Select a preset...',
    'prep.delete_preset': 'Delete Preset',
    'prep.type_copilot_desc': 'Tells you what to say right now',
    'prep.type_minutes_desc': 'Decisions & action items',
    'prep.type_learning_desc': 'Key concepts & review points',
    'prep.type_copilot_tooltip': '6-lens analysis, recommended remarks, tone mirroring, discussion tracker',
    'prep.type_minutes_tooltip': 'Summary, key discussions, decisions, action items',
    'prep.type_learning_tooltip': 'Key concepts, comprehension check, questions to explore',
    'prep.agenda_goal': 'What is the goal?',
    'prep.agenda_goal_hint': 'Goals to achieve...',
    'prep.agenda_context': 'Background/context?',
    'prep.agenda_context_hint': 'Relevant background info...',
    'prep.agenda_topics': 'Key topics to discuss?',
    'prep.agenda_topics_hint': 'List main agenda items...',
    'prep.agenda_outcomes': 'Expected outcomes/decisions?',
    'prep.agenda_outcomes_hint': 'Expected decisions or conclusions...',
    'prep.photo_card': 'Photo',
    'prep.photo_upload': 'Upload image file',
    'prep.photo_camera': 'Take photo',
    'prep.find_reference': 'Find past session',
    'prep.ref_search_title': 'Find past session',
    'prep.ref_search_placeholder': 'Search by title, tag, attendee...',
    'prep.ref_confirm': 'Select',
    'prep.ref_suggest_loading': 'Generating agenda suggestions...',
    'prep.ref_suggest_label': 'Follow-up suggestions:',
    'prep.ref_viewer_transcript': 'Transcript',
    'prep.ref_viewer_analysis': 'AI Analysis',
    'prep.ref_no_transcript': 'No transcript available.',
    'prep.ref_no_analysis': 'No analysis available.',
    'prep.ref_participants_more': 'and {n} more',
    'prep.recent_attendees': 'Recent attendees',
    'prep.group_all': 'All',
    'prep.contact_search': 'Search people...',
    'prep.group_select_all': 'Select All',
    'prep.add_attendee': '+ Add',
    'prep.ocr_attendee': 'Photo OCR',
    'prep.add_new_contact': 'Add new person',
    'prep.new_contact_hint': 'Name/Title then Enter (e.g. John/Manager)',
    'prep.no_group': 'No group',
    'prep.ocr_title': 'Business card OCR',
    'prep.ocr_capture': 'Capture',
    'prep.ocr_result': 'OCR Result — Edit before adding',
    'prep.ocr_confirm': 'Add person',
    'prep.ocr_retry': 'Retry',
    'prep.manage_group': 'Manage group',
    'prep.group_name_hint': 'Group name...',
    'prep.save_group': 'Save',
    'prep.delete_group': 'Delete',
    'prep.no_contacts': 'No people yet. Add one!',
    'prep.group_created': 'Group created!',
    'prep.group_saved': 'Group saved!',
    'prep.group_deleted': 'Group deleted!',
    'prep.contact_added': 'Person added!',

    // People
    'contacts.title': 'People',
    'contacts.search': 'Search people...',
    'contacts.add': 'Add Person',
    'contacts.name': 'Name',
    'contacts.company': 'Company',
    'contacts.no_contacts': 'No contacts yet.',
    'contacts.save': 'Save',
    'contacts.cancel': 'Cancel',


    // Analyze cooldown
    'toast.analyze_cooldown': 'Please wait before analyzing again.',
    'demo.loaded': 'Demo data loaded — 65 transcript lines',
    'demo.loaded2': 'Demo 2 loaded — extended transcript (115 lines, ~90min)',

    // Session quick start
    'meeting.quick_start_title': 'Start a new session',
    'meeting.launcher_record': 'Start recording now',
    'meeting.setup_options_title': 'Or set up first',
    'meeting.quick_start': 'Quick Start',
    'meeting.quick_start_desc': 'Chat with AI to set your meeting goal',
    'meeting.meeting_prep': 'Listen Prep',
    'meeting.meeting_prep_desc': 'Deep setup, step by step',
    'meeting.meeting_search': 'Search Sessions',
    'meeting.meeting_search_desc': 'Browse past session records',
    'meeting.preset_start': 'Preset',
    'meeting.preset_start_desc': 'Start from saved preset',
    'meeting.no_presets': 'No presets saved yet',
    // Start screen (launcher.js / quick-start.js)
    'start.history': 'History',
    'start.mic_check': 'Mic check',
    'start.mic_checking': 'Checking microphone & 24kHz STT…',
    'start.mic_check_ok': 'Ready · {khz}kHz · {level} · {cloud}',
    'start.mic_check_fail': 'Mic check failed ({reason}) — check browser permission',
    'start.mic_signal_ok': 'Mic input OK',
    'start.mic_signal_quiet': 'Quiet (speak closer)',
    'start.mic_cloud_ok': 'Cloud STT ready',
    'start.mic_cloud_fallback': 'Local/Fallback STT',
    'start.mode_auto': 'Auto',
    'start.mode_auto_short': 'Auto',
    'start.mode_auto_desc': 'Start right away — AI detects lecture, meeting, or 1:1 automatically.',
    'start.mode_preset': 'Situation',
    'start.mode_deep': 'Deep Help',
    'start.mode_deep_desc': 'Tell AI what you want help with during this session.',
    'start.quick_goal_placeholder': 'What should AI help with today? (optional)',
    'start.deep_base_label': 'Base situation',
    'start.deep_goals_label': 'What should AI help you with?',
    'start.deep_custom_placeholder': 'Specific request (e.g. compare vendor quotes, catch risks)',
    'start.deep_save_preset': 'Save as preset',
    'start.deep_save_prompt': 'Enter a name for this preset',
    'start.deep_select_first': 'Pick at least one help goal or enter a request first.',
    'start.deep_full_setup': 'Attendees & files →',
    'start.goal_applied': 'Help goal updated for this session.',
    'start.help_drawer_label': 'What should AI help with? (optional)',
    'start.help_drawer_selected': 'AI focus',
    'start.settings': 'Settings',
    'start.presets_label': 'Session type',
    'start.record': 'Start recording',
    'start.record_title': 'Start recording (Enter) · 1/2/3 pick a type',
    'start.recent': 'Recent',
    'start.recent_empty': 'Saved sessions will show up here',
    'start.add_preset': 'Make a preset with AI',
    'start.my_preset': 'My preset',
    'start.custom_hint': 'Long-press to edit or delete',
    'start.edit': 'Edit',
    'start.delete': 'Delete',
    'start.delete_confirm': 'Delete the “{name}” preset?',
    'start.deleted': 'Preset deleted',
    'start.edit_title': 'Edit preset',
    'start.field_name': 'Name',
    'start.field_desc': 'One-line description',
    'start.field_chips': 'Chat suggestions (one per line)',
    'start.field_prompt': 'Live analysis instructions',
    'start.saved': 'Preset saved',
    'qp.applied': 'Started with “{name}”',
    // In-recording type switch
    'session_type.aria': 'Session type: {name}. Tap to change',
    'session_type.title': 'Change the session type',
    'session_type.hint': 'The whole recording so far is analyzed again with the new type, and the final document follows it.',
    'session_type.switched': 'Switched to “{name}”',
    // Final document format
    'doc_kind.label': 'Format',
    'doc_kind.lecture': 'Lecture notes',
    'doc_kind.meeting': 'Minutes',
    'doc_kind.conversation': 'Conversation notes',
    'doc_kind.regen_confirm': 'Remake it as {name}? The current version stays under Versions.',
    'doc_kind.remake': 'Remake',
    'settings.preset_conversation': 'Conversation Notes',
    'meeting.ai_setup': 'Quick Start',
    'meeting.ai_setup_desc': 'AI sets up for your situation',
    'meeting.deep_setup': 'Meeting Prep',
    'meeting.deep_setup_desc': 'Enter attendees, materials and agenda ahead of time',
    'pb.title': 'Make a preset with AI',
    'pb.input_placeholder': 'Tell me about your situation...',
    'pb.back_to_chat': '← Back to Chat',
    'pb.save_preset': '💾 Save as Preset',
    'pb.start': '▶ Save & start',
    'pb.greeting': 'What conversation are you heading into today?\nI\'ll be right beside you, catching what you might miss 💪\n\nJust give me a quick rundown!',
    'pb.or_describe': 'Or describe your situation:',
    'pb.generating': 'Setting things up for you...',
    'pb.saved': 'Saved as preset!',
    'pb.quick_make': 'Make it like this',
    'pb.quick_make_msg': 'Looks good — make it as is.',
    'pb.no_api': 'AI proxy not available. Please check settings.',
    'pb.card_name': 'Preset Name',
    'pb.card_description': 'Description',
    'pb.card_analysis': 'Analysis Prompt',
    'pb.card_chat': 'Chat AI Role',
    'pb.card_presets': 'Suggested Questions',
    'pb.card_memo': 'Memo Guide',
    'pb.card_context': 'Context',
    'pb.chip_work': 'Work Meeting',
    'pb.chip_consult': 'Consultation',
    'pb.chip_present': 'Presentation/Interview',
    'pb.chip_brainstorm': 'Brainstorming',
    'pb.chip_learn': 'Learning/Lecture',

    // Document Generator
    'dg.button_label': 'AI Document',
    'dg.title': 'AI Document Generator',
    'dg.input_placeholder': 'What document would you like?',
    'dg.greeting': 'What document would you like me to create from this meeting?\n\nFor example:\n• "Draft a proposal"\n• "Write an email draft"\n• "Organize as a report"\n\nJust tell me the format!',
    'dg.chip_email': 'Email',
    'dg.chip_proposal': 'Proposal',
    'dg.chip_report': 'Report',
    'dg.chip_action_list': 'Action List',
    'dg.chip_summary_mail': 'Summary Email',
    'dg.chip_followup': 'Follow-up Email',
    'dg.back_to_chat': '← Back to Chat',
    'dg.new_doc': '+ New Document',
    'dg.copy': 'Copy',
    'dg.copied': 'Copied!',
    'dg.download_md': 'MD',
    'dg.download_docx': 'Word',
    'dg.download_pdf': 'PDF',
    'dg.save': 'Save',
    'dg.saved': 'Document saved!',
    'dg.no_api': 'API proxy not available. Please check settings.',
    'dg.no_meeting': 'No meeting data available.',

    // Deep Setup
    'ds.title': 'Listen Prep',
    'ds.step1': 'Basic Info',
    'ds.step2': 'Context',
    'ds.step3': 'AI Setup',
    'ds.step4': 'Ready',
    'ds.step3_files': 'Files',
    'ds.step4_ai': 'AI Setup',
    'ds.step5_ready': 'Ready',
    'ds.step1_desc': 'Enter basic meeting info.',
    'ds.step2_desc': 'Add a brief description, reference meetings, or files.',
    'ds.step2_skip': 'Skip',
    'ds.step3_greeting': 'Analyzing your meeting info...',
    'ds.step4_greeting': 'Analyzing your meeting info...',
    'ds.step3_context_card': 'What AI knows',
    'ds.step4_title': 'Ready to go!',
    'ds.step5_title': 'Ready to go!',
    'ds.btn_start': '▶ Start',
    'ds.btn_save_preset': '💾 Save as Preset',
    'ds.btn_edit': '← Edit',
    'ds.chip_skip': 'Skip',
    'ds.summary_situation': 'Situation',
    'ds.summary_attendees': 'Attendees',
    'ds.summary_focus': 'Focus Points',
    'ds.summary_datetime': 'Date & Time',
    'ds.summary_location': 'Location',
    'ds.summary_description': 'Description',
    'ds.summary_links': 'Linked Meetings',
    'ds.datetime': 'Date & Time',
    'ds.location': 'Location',
    'ds.location_placeholder': 'Search or enter location',
    'ds.attendees': 'Attendees',
    'ds.description': 'One-line description',
    'ds.description_placeholder': 'What is this meeting about?',
    'ds.ref_meetings': 'Reference Meetings',
    'ds.files': 'Files',
    // Meeting Links
    'link.title': 'Linked Meetings',
    'link.add': '+ Link',
    'link.search_placeholder': 'Search meetings to link...',
    'link.empty': 'No linked meetings',
    'link.unlink_confirm': 'Unlink this meeting?',

    // Analysis Style Modal
    'panel.analysis_style': 'Change Analysis Style',
    'asm.title': 'Change Analysis Style',
    'asm.presets_title': 'Saved Analysis Styles',
    'asm.presets_desc': 'Switch between built-in and custom styles',
    'asm.save_style': 'Save this style',
    'asm.ai_chat_label': 'Change direction with AI',
    'asm.ai_chat_desc': 'Not happy with the current analysis?',
    'asm.history_label': 'Analysis History',
    'asm.history_desc': 'Browse previous analysis results',
    'asm.saved_styles': 'Saved Styles',
    'asm.history_empty': 'No analysis results yet',
    'asm.builtin_styles': 'Built-in Styles',
    'asm.confirm_delete': 'Delete this analysis style?',
    'asm.save_title': 'Save this analysis style',
    'panel.copy_md_title': 'Copy as Markdown',
    'panel.analyze_title': 'Analyze now',

    // Prompt Adjuster
    'panel.prompt_adjust': 'Change Style',
    'pa.title': 'Change Analysis Style',
    'pa.input_placeholder': 'e.g., More concise, focus on action items...',
    'pa.greeting': 'What would you like to change about the AI analysis?\nFor example: "Too long", "Focus on key points", "Add sentiment analysis" — just tell me!',
    'pa.saved': 'Prompt updated!',
    'pa.reanalyzing': 'Re-analyzing with updated prompt...',
    'sh.title': 'Style History',
    'sh.current': 'Current Style',
    'sh.view_full': 'View full prompt',
    'sh.empty': 'No style change history yet.',
    'sh.restore': 'Restore',
    'sh.restore_reanalyze': 'Restore + Re-analyze',
    'sh.view': 'View prompt',
    'sh.delete': 'Delete',
    'sh.clear_all': 'Clear all history',
    // UX: in-app dialogs (ui/dialogs.js)
    'sh.clear_all_confirm': 'Clear all history?',
    'sh.view_btn': 'View',
    'sh.restored': 'Restored to "{label}" style',
    'dialog.ok': 'OK',
    'dialog.cancel': 'Cancel',
    'dialog.delete': 'Delete',
    'dialog.save': 'Save',
    'dialog.load': 'Load',
    'dialog.resume': 'Resume',
    'dialog.send': 'Send',
    'dialog.reset': 'Reset',
    'dialog.add': 'Add',
    'auth.login_failed_title': 'Sign-in failed',
    'auth.login_failed': 'Could not sign in: {msg}',
    'sh.back': 'Back',
    'preset_save.name_placeholder': 'Preset name',
    'preset_save.desc_placeholder': 'Brief description (optional)',
    'preset_save.save': 'Save',
    'preset_save.cancel': 'Cancel',
    'preset_save.success': 'Saved as preset!',
    'preset_save.name_required': 'Please enter a name',
    'preset_save.btn_tooltip': 'Save as preset',
    'toast.recording_started': 'Recording started. Speak to transcribe.',
    'toast.wake_lock_failed': 'This device can’t keep the screen on automatically. Keep the screen on so recording isn’t interrupted.',
    'toast.gemini_fallback_active': 'Using your personal Gemini key',
    'toast.ai_unavailable': 'AI is unavailable: the server has no OpenAI key configured',
    'transcript.connecting': 'Connecting to speech service...',
    'transcript.connecting_hint': 'This may take a moment on mobile networks.',
    'transcript.waiting': 'Listening for speech...',
    'transcript.waiting_hint': 'Speak and it will be transcribed automatically.',
    'transcript.idle': 'Ready to record',
    'transcript.idle_hint': 'Press the record button to start.',
    'ai.idle': 'Waiting for session',
    'ai.idle_hint': 'Start recording to enable AI analysis.',
    'chat.idle': 'Chat ready',
    'chat.idle_hint': 'Start a session to ask AI about your meeting.',
    'stt.connected': 'Speech service connected.',
    'stt.reconnected': 'Speech service reconnected.',

    // End Meeting Modal
    'end_meeting.title': 'Save Meeting',
    'end_meeting.edit_title': 'Edit Meeting Info',
    'end_meeting.edit_info_btn': 'Save Info',
    'end_meeting.meeting_title': 'Meeting Title',
    'end_meeting.tags': 'Tags',
    'end_meeting.categories': 'Categories',
    'end_meeting.importance': 'Importance',
    'end_meeting.participants': 'Participants',
    'end_meeting.location': 'Location',
    'end_meeting.location_placeholder': 'Search or add location...',
    'end_meeting.recent_locations': 'Recent',
    'end_meeting.all_locations': 'All Locations',
    'end_meeting.add_location': 'Add',
    'end_meeting.datetime': 'Date / Time',
    'end_meeting.export_minutes': 'Export Minutes',
    'end_meeting.view_minutes': 'View Minutes',
    'end_meeting.export_transcript': 'Export Transcript',
    'end_meeting.export_generating': 'Generating minutes...',
    'end_meeting.generate_minutes': 'Generate Minutes',
    'end_meeting.save': 'Save',
    'end_meeting.save_and_generate': 'Save & write minutes',
    'end_meeting.more_details': 'Date · place · people · tags',
    'end_meeting.cancel': 'Cancel',
    'end_meeting.title_hint': 'Select an AI suggestion or type your own',
    'end_meeting.title_generating': 'Generating suggestions...',
    'end_meeting.title_error': 'Failed to generate suggestions',
    'end_meeting.retry': 'Retry',
    'end_meeting.tags_generating': 'Generating tag suggestions...',
    'end_meeting.tags_error': 'Failed to generate tags',
    'end_meeting.title_placeholder': 'Enter meeting title',
    'end_meeting.add_tag': 'Add tag...',
    'end_meeting.add_participant': 'Add name...',
    'end_meeting.search_participant': 'Search name...',
    'end_meeting.tab_search': 'Search',
    'end_meeting.tab_register': 'Register',
    'end_meeting.participant_title': 'Title',
    'end_meeting.no_participants': 'No people registered.',
    'end_meeting.contacts': 'People',
    'end_meeting.recent_tags': 'Recent',
    'minutes_model.title': 'Select AI Model',
    'end_meeting.flash_desc': 'Fast and lightweight',
    'end_meeting.pro_desc': 'Detailed and precise',
    'end_meeting.minutes_quality': 'Minutes Quality',
    'end_meeting.generating_minutes': 'Generating minutes...',
    'end_meeting.close_background': 'Close (continue in background)',
    'end_meeting.minutes_complete': 'Minutes complete!',
    'end_meeting.minutes_error': 'Minutes generation failed',
    'end_meeting.close': 'Close',
    'end_meeting.saving': 'Saving...',
    'end_meeting.correcting': 'Checking the transcript... ({done}/{total})',
    'end_meeting.edit_saved': 'Meeting info updated!',
    'end_meeting.last_modified': 'Last modified',
    'end_meeting.save_complete': 'Meeting saved!',
    'end_meeting.post_view_minutes': 'View Minutes',
    'end_meeting.post_export': 'Export',
    'end_meeting.post_edit': 'Edit Info',
    'end_meeting.post_resume': 'Resume Meeting',
    'end_meeting.post_new': 'New Meeting',
    'end_meeting.post_close': 'Close',

    // Minutes Generation Modal
    'minutes.select_quality': 'Select Minutes Quality',
    'minutes.flash_desc': 'Summary',
    'minutes.flash_sub': 'Just the essentials',
    'minutes.pro_desc': 'In-depth',
    'minutes.pro_sub': 'Catches what you missed',
    'minutes.pro_usage': 'Used {n} times this month',
    'minutes.skip': 'Skip minutes',
    'minutes_preview.title': 'Meeting Minutes',
    'minutes_preview.prompt_edit': 'Change Minutes Style',
    'minutes_preview.export': 'Export',
    'minutes_preview.prev_versions': 'Versions',
    'minutes_preview.version_restore': 'Restore',
    'minutes_preview.prompt_reference': 'Reference Style',
    'minutes_preview.prompt_reference_hint': 'Paste reference minutes here. We\u2019ll generate in a similar format.',
    'minutes_preview.prompt_base': 'Base Prompt',
    'minutes_preview.prompt_instruction': 'User Instruction',
    'minutes_preview.prompt_instruction_hint': 'e.g., "Summarize key decisions", "Create action items table by attendee"',
    'minutes_preview.save_preset': 'Save Preset',
    'minutes_preview.delete_preset': 'Delete',
    'minutes_preview.preset_delete_confirm': 'Delete this preset?',
    'minutes_preview.preset_deleted': 'Preset deleted',
    'minutes_preview.preset_name': 'Preset name:',
    'minutes_preview.preset_saved': 'Preset saved',
    'minutes_preview.preset_select': 'Select preset',
    'minutes_preview.reset_default': 'Reset',
    'minutes_preview.apply': 'Apply',
    'minutes_preview.more_detail': 'More Detail',
    'minutes_preview.summarize': 'Summarize',
    'minutes_preview.custom_placeholder': 'Custom instruction...',
    'minutes_preview.section_refined': 'Section updated',
    'minutes_preview.section_refine_fail': 'Failed to refine:',
    'minutes_preview.regenerate': 'Regenerate',
    'minutes_preview.regen_confirm': 'Confirm',
    'minutes_preview.regen_title': 'Regenerate Minutes',
    'minutes_preview.regen_confirm': 'Regenerate the minutes? The current version is kept in the version history.',
    'minutes_preview.regen_flash_desc': 'Fast and lightweight',
    'minutes_preview.regen_pro_desc': 'Detailed and precise',
    'minutes_preview.generated_with': 'Generated with the final model',
    'toast.minutes_generating_bg': 'Generating minutes in the background',
    'toast.minutes_still_generating': 'Still generating...',

    // Panel inbox
    'panel.inbox': 'Inbox',

    // Settings Data tab
    'settings.tab_data': 'Data',
    'settings.participants': 'Participants',
    'settings.contacts_title': 'People',
    'settings.contacts_tab_add': 'Add',
    'settings.contacts_tab_search': 'Search',
    'settings.scan_card': 'Scan Business Card',
    'settings.scan_card_btn': 'Scan Card',
    'settings.drop_card_hint': 'or click below to upload',
    'settings.card_queue_waiting': 'Waiting...',
    'settings.card_queue_processing': 'Scanning...',
    'settings.card_queue_done': 'Scanned',
    'settings.card_queue_error': 'Failed',
    'settings.card_queue_saved': 'Saved!',
    'settings.card_save_all': 'Save All',
    'settings.contacts_import': 'Import People',
    'settings.export_csv': 'Export People',
    'settings.contacts_imported': 'people imported',
    'settings.starred_only': 'Show starred only',
    'settings.placeholder_title': 'Title/Position',
    'settings.locations': 'Locations',
    'settings.categories': 'Categories',
    'settings.add': 'Add',
    'settings.no_items': 'No items yet.',
    'settings.placeholder_name': 'Name',
    'settings.placeholder_company': 'Company',
    'settings.placeholder_location': 'Location name',
    'settings.placeholder_category': 'Category name',
    'settings.category_hint_placeholder': 'AI hint for this category (optional)',
    'settings.open_contacts': 'Manage People',
    'settings.open_locations': 'Manage Locations',
    'settings.open_categories': 'Manage Categories',
    'settings.search_contacts': 'Search people...',
    'settings.search_filter_all': 'All',
    'settings.click_to_edit_detail': 'Click to edit details',
    'settings.toggle_star': 'Toggle favorite',
    'settings.drop_card_image': 'Drop business card image here',
    'settings.add_contacts_from_group': 'Add People',

    // History filters
    'history.filter_all_categories': 'All Categories',
    'history.filter_all_ratings': 'All Ratings',
    'history.filter_tag': 'Filter by tag...',

    // Sort options
    'history.sort_newest': 'Newest first',
    'history.sort_oldest': 'Oldest first',
    'history.sort_rating': 'Highest rated',
    'history.sort_duration': 'Longest',
    'history.sort_title': 'Title A-Z',

    // Relative time
    'history.time_just_now': 'Just now',
    'history.time_minutes_ago': '{n}m ago',
    'history.time_hours_ago': '{n}h ago',
    'history.time_days_ago': '{n}d ago',
    'history.time_weeks_ago': '{n}w ago',
    'history.time_months_ago': '{n}mo ago',

    // Group headers
    'history.group_today': 'Today',
    'history.group_yesterday': 'Yesterday',
    'history.group_this_week': 'This week',
    'history.group_this_month': 'This month',
    'history.group_older': 'Older',

    // Meeting title placeholder
    'meeting.title_placeholder': 'Meeting title...',

    // Chat presets
    'settings.chat_presets': 'Chat Preset Questions',
    'settings.chat_preset_placeholder': 'Enter preset question...',
    'settings.reset_defaults': 'Reset Defaults',

    // Settings footer & modal
    'settings.save_settings': 'Save',
    'settings.close': 'Close',
    'settings.reset_all': 'Reset All',
    'settings.danger_zone_title': 'Danger zone',
    'settings.danger_zone_hint': 'Resets every setting back to its default. Meetings are kept. This cannot be undone.',
    'settings.meeting_language': 'Meeting language',
    'settings.data_title': 'Data',
    'settings.backup_export': 'Export backup',
    'settings.backup_import': 'Restore from backup',
    'settings.backup_hint': 'One JSON file with every meeting, person, place, preset and setting. Audio recordings are not included.',
    'settings.backup_exported': 'Backup saved ({n} meetings).',
    'settings.backup_invalid': 'This file is not a Meeting AI backup.',
    'settings.backup_error': 'Backup failed. Please try again.',
    'settings.backup_import_confirm': 'Replace all current meetings and settings with this backup? The page will reload.',
    'settings.chat_custom': 'AI chat customization',
    'settings.account_title': 'Account & sync',
    'settings.manual_sync': 'Sync now',
    'settings.unsaved_changes': 'Unsaved changes',
    'settings.unsaved_modal_text': 'You have unsaved changes. What would you like to do?',
    'settings.save_and_close': 'Save',
    'settings.discard': "Don't Save",
    'settings.cancel': 'Cancel',
    'settings.saved': 'Settings saved.',
    'settings.reset_confirm': 'Reset all settings to defaults? This cannot be undone.',
    'settings.reset_done': 'All settings reset to defaults.',

    // Copy & Compare
    'panel.copy_md': 'Copy',
    'panel.compare': 'Compare',
    'toast.copied_md': 'Copied as Markdown!',
    'toast.empty_meeting': 'Nothing to save — no transcript, memos, or chats yet.',
    'toast.empty_ended': 'Ended empty session.',
    'empty_end.title': 'No transcript text yet',
    'empty_end.desc': 'Audio was recorded, though no text was transcribed. What would you like to do?',
    'empty_end.retry_transcribe': 'Retry transcription from audio',
    'empty_end.transcribing': 'Transcribing audio…',
    'empty_end.keep_audio': 'Save audio only',
    'empty_end.discard': 'End & discard',
    'empty_end.audio_saved': 'Audio recording saved.',

    'end_meeting.stat_duration': 'Duration',
    'end_meeting.stat_transcript': 'Transcript lines',
    'end_meeting.stat_bookmarks': 'Bookmarks',
    'end_meeting.stat_memos': 'Memos',
    'end_meeting.stat_analyses': 'Analyses',
    'end_meeting.stat_chats': 'Chats',

    // End meeting confirmation (30min+)
    'end_confirm.message': 'End this meeting?',
    'end_confirm.stats': '{duration} · {lines} transcript lines',
    'end_confirm.cancel': 'Cancel',
    'end_confirm.confirm': 'End Meeting',
    'discard.button': 'Cancel without saving',
    'discard.title': 'Cancel this meeting without saving?',
    'discard.warning': 'Nothing will be saved: the transcript, memos, analyses and audio so far will be discarded. This cannot be undone.',
    'discard.stats': '{lines} transcript lines · {memos} memos',
    'discard.cancel': 'Keep',
    'discard.confirm': 'Cancel meeting',
    'toast.meeting_discarded': 'Meeting cancelled — nothing was saved.',

    // Draft recovery
    'draft.recovery_message': 'Unsaved meeting found (last saved {time}, {lines} lines). Recover?',
    'draft.crash_recovery_message': 'A meeting was interrupted (last saved {time}, {lines} lines). Resume?',
    'draft.recover': 'Resume',
    'draft.save_and_end': 'Save & End',
    'draft.discard': 'Discard',
    'draft.recovered_status': 'Recovered from draft',
    'draft.crash_recovered_status': 'Recovered after interruption',
    'toast.draft_recovered': 'Meeting recovered from draft.',
    'toast.crash_recovered': 'Meeting recovered after interruption. Tap record to resume.',

    'compare.title': 'Prompt A/B Compare',
    'compare.prompt_a': 'Prompt A',
    'compare.prompt_b': 'Prompt B',
    'compare.run': 'Run Comparison',
    'compare.running': 'Analyzing...',
    'compare.current_prompt': '(Current Prompt)',
    'compare.error': 'Analysis failed',
    'compare.set_default': 'Set as Default Prompt',
    'compare.set_default_success': 'Prompt set as default',
    'compare.progress_a_done': 'A \u2713 / B analyzing...',
    'compare.progress_b_done': 'A analyzing... / B \u2713',

    // Custom prompt presets
    'preset.delete_confirm': 'Delete this preset?',

    // Guards
    'guard.idle_warning': 'No speech detected for 15 minutes. Recording will auto-stop in 5 minutes.',
    'guard.idle_auto_stopped': 'Recording auto-stopped due to 20 minutes of silence.',
    'guard.max_duration': 'Recording auto-stopped after 6 hours.',
    'guard.strategy_fallback': 'Transcript is long — switched to smart strategy for this analysis.',
    'guard.chat_large_confirm': 'Transcript is very large ({lines} lines). Send to AI?',

    // Import (P-4 + P-6)
    'import.launcher_label': 'Import',
    'import.launcher_desc': 'Paste text or upload audio',
    'import.recording_warning': 'Please stop recording before importing a transcript.',
    'import.title': 'Import Transcript',
    'import.subtitle': 'Bring your past recordings or transcripts into meeting-ai.',
    'import.subtitle': 'Bring your past recordings or transcripts into meeting-ai.',
    'import.tab_text': 'Paste Text',
    'import.tab_audio': 'Upload Audio',
    'import.text_placeholder': 'Paste transcript here...\n\nSupported formats:\n- Plain text (one line per sentence)\n- Timestamped: [00:00] Text here\n- With speakers: Speaker A: Text here',
    'import.drop_hint': 'Drop audio file here or click to browse',
    'import.language': 'Language',
    'import.transcribing': 'Transcribing...',
    'import.transcribe': 'Transcribe',
    'import.cancel': 'Cancel',
    'import.confirm': 'Import & Analyze',
    'import.stats': '{lines} lines, {chars} characters',
    'import.empty_text': 'Please paste some text to import.',
    'import.text_success': 'Imported {lines} lines',
    'import.upload_success': 'Transcribed {lines} lines',
    'import.file_too_large': 'File too large (max 4.5MB)',
    'import.no_speech': 'No speech detected in the audio.',
    'import.transcribe_error': 'Transcription failed',
    'import.status_imported': 'Imported transcript',
    'import.status_uploaded': 'Audio transcript',

    // History badges (P-4/P-6)
    'history.imported': 'Imported',
    'history.audio_import': 'Audio Import',
    'history.has_audio': 'Has audio recording',

    // Audio recording (P-5)
    'settings.audio_recording': 'Audio Recording',
    'settings.audio_toggle': 'Save original audio with transcript',
    'settings.audio_retention': 'Auto-cleanup',
    'settings.audio_7days': '7 days',
    'settings.audio_30days': '30 days',
    'settings.audio_90days': '90 days',
    'settings.audio_never': 'Never',
    'settings.audio_storage_hint': 'Kept on this device only (browser storage) and never uploaded — unless you choose speaker separation for a session. Cleared if browser data is deleted.',
    'settings.audio_storage_info': '{count} recordings · {size} MB',
    'settings.audio_no_recordings': 'No recordings stored',
    'settings.audio_storage_unavailable': 'Browser storage not available',
    'settings.audio_delete_all': 'Delete All Recordings',
    'settings.audio_delete_confirm': 'Delete all saved audio recordings? This cannot be undone.',
    'settings.audio_deleted': 'Deleted {n} recordings',
    'settings.audio_delete_error': 'Failed to delete recordings',

    // Analytics opt-out
    'settings.analytics': 'Usage Analytics',
    'settings.analytics_toggle': 'Share anonymous usage data',
    'settings.analytics_hint': 'Anonymous feature usage only. No personal data collected.',

    // Usage limiter
    'usage.approaching': '{remaining} {category} uses left today',
    'usage.exhausted': 'Daily {category} limit reached. Resets at midnight.',
    'usage.model_downgraded': 'Today\'s limit for the high-quality model is used up — using the light model instead.',
    'usage.cat.analysis': 'analysis',
    'usage.cat.chat': 'chat',
    'usage.cat.minutes': 'minutes',
    'usage.cat.docgen': 'document',
    'usage.cat.tags': 'tagging',
    'usage.cat.prep': 'prep',
    'usage.cat.pro_model': 'High-quality model (minutes, documents)',
    'usage.cat.correction': 'correction',
    'usage.cat.refine': 'refine',
    'usage.cat.prompt_adj': 'prompt',

    'viewer.download_audio': 'Download audio',
    'viewer.click_to_seek': 'Click timestamp to seek',
    'end_meeting.download_audio': 'Download Recording',
    'end_meeting.audio_warn': 'Download recommended — auto-deleted after 30 days',
    'end_meeting.audio_warn_days': 'Download recommended — auto-deleted after {days} days',
    'end_meeting.audio_warn_manual': 'Download recommended — stored in browser only',
    'end_meeting.audio_not_found': 'Recording not found',
    'end_meeting.audio_downloaded': 'Downloaded',
    'end_meeting.audio_download_error': 'Download failed',
    'end_meeting.audio_auto_download_notice': 'Will auto-download when saved',
    'settings.audio_auto_download': 'Auto-download on save',

    // Preset Create Gateway
    'preset_create.title': 'Create Custom Preset',
    'preset_create.ai_title': 'Create with AI',
    'preset_create.ai_desc': 'Describe your situation and AI will create the optimal preset',
    'preset_create.manual_title': 'Manual Entry',
    'preset_create.manual_desc': 'Write prompts and settings yourself',

    // Preset Manual Form
    'preset_manual.title': 'Create Preset Manually',
    'preset_manual.name': 'Name *',
    'preset_manual.description': 'Description',
    'preset_manual.analysis_prompt': 'Analysis Prompt',
    'preset_manual.chat_system_prompt': 'Chat System Prompt',
    'preset_manual.chat_presets': 'Suggested Questions',
    'preset_manual.memo_hint': 'Memo Guide',
    'preset_manual.context': 'Context',
    'preset_manual.cancel': 'Cancel',
    'preset_manual.save': 'Save',
    'preset_manual.name_required': 'Please enter a preset name',
    'preset_manual.add_question_placeholder': 'Enter a question...',
    'preset_manual.saved': 'Preset saved!',

    // Misc
    'minutes': '{n} minutes',
    'meeting_title': 'Meeting {date} {time}',

    // ===== 1:1 pocket mode + 자료 붙이기 (pocket-mode.js, session-materials.js) =====
    'pocket.default_name': '1:1 conversation',
    'pocket.recording': 'Recording',
    'pocket.peek': 'Show screen',
    'pocket.return': 'Pocket mode',
    'pocket.aria': 'Recording a 1:1 conversation. Tap anywhere to mark a moment as important.',
    'pocket.tap_hint': 'Tap anywhere to mark this moment as important',
    'pocket.hold_to_end': 'Hold to end',
    'pocket.hearing': 'Hearing you',
    'pocket.quiet': 'Quiet — still recording',
    'pocket.listening': 'Listening',
    'pocket.marks': '{n} marked as important',
    'pocket.marked': '⭐ Marked at {time}',
    'pocket.marker_text': '⭐ Marked important',
    'pocket.ai_waiting_hint': 'A 1:1 conversation is recorded only — no live analysis. Your conversation notes are written when you end.',
    'materials.button': 'Paste material',
    'materials.from_file': 'From a file…',
    'materials.button_title': 'Paste a syllabus, agenda or slide text — the AI uses it as background',
    'materials.title': 'Paste material',
    'materials.edit_title': 'Attached material',
    'materials.desc': 'Syllabus, agenda, slide text… The next analysis, the chat and the final notes use it as background (it is not treated as something said).',
    'materials.placeholder': 'Paste text here',
    'materials.save': 'Attach',
    'materials.update': 'Save',
    'materials.cancel': 'Cancel',
    'materials.remove': 'Remove',
    'materials.remove_one': 'Remove material: {name}',
    'materials.chip': 'Material',
    'materials.chip_title': 'View / edit',
    'materials.count': '{n} characters',
    'materials.too_long': 'only the first {n} are kept',
    'materials.added': 'Material attached — used by the chat and this session’s analysis',
    'materials.added_live': 'Material attached — applied from the next analysis',

    // ---- Speaker separation engine (diarize.js) ----
    'diarize.me': 'Me',
    'diarize.other': 'Other',
    'diarize.speaker_n': 'Speaker {n}',
    'diarize.err_no_audio': 'This session has no recording',
    'diarize.err_decode': "Couldn't read the recording on this device",
    // Speaker diarization (diarize)
    'diarize.option_title': 'Re-transcribe with speakers',
    'diarize.checking': 'Checking the recording…',
    'diarize.no_audio': 'Needs a recording of this session',
    'diarize.too_short': 'The recording is too short',
    'diarize.sub_1on1': 'Splits into me / them · about {time} · about {cost}',
    'diarize.sub_meeting': 'Splits the transcript by speaker · about {time} · about {cost}',
    'diarize.est_sec': '{n} s',
    'diarize.est_min': '{n} min',
    'diarize.stage_upload': 'Uploading the recording…',
    'diarize.stage_transcribe': 'Re-transcribing by speaker…',
    'diarize.stage_align': 'Matching speakers across parts…',
    'diarize.stage_name': 'Working out who is who…',
    'diarize.running': 'Separating speakers…',
    'diarize.done': 'Speakers separated',
    'diarize.failed': 'Could not separate speakers. The transcript is unchanged.',
    'diarize.failed_fallback': 'Could not separate speakers — the note uses the live transcript instead',
    'diarize.fail_rate_limited': 'Too many requests right now — try separating speakers again in a few minutes.',
    'diarize.fail_network': 'The connection dropped — check your internet and try again.',
    'diarize.fail_server': 'The speaker service had a problem — try again in a moment.',
    'diarize.fail_tail_note': 'The note uses the live transcript.',
    'diarize.fail_tail_unchanged': 'The transcript is unchanged.',
    'diarize.viewer_button': 'Separate speakers',
    'diarize.rerun': 'Separate again',
    'diarize.rerun_confirm': 'Separate speakers again from the recording? The speaker names you set are kept.',
    'diarize.regen_note': 'Update note',
    'diarize.regen_confirm': 'Rewrite the note with the speaker names?',
    'diarize.make_confirm': 'Write a note with the speaker names now?',
    'diarize.regen_ok': 'Write note',
    'diarize.note_running': 'Writing the note with speakers…',
    'diarize.note_done': 'Note rewritten with speakers',
    'speakers.label': 'Speakers:',
    'speakers.swap': 'Swap',
    'speakers.swap_hint': 'Swap who is me and who is the other person',
    'speakers.rename_hint': 'Tap to rename',
    'speakers.show_live': 'Original transcript',
    'speakers.live_title': 'Original live transcript',
    'speakers.live_hint': 'What was transcribed live, before speakers were separated.',
    'speakers.live_empty': 'No live transcript was kept.',
    'speakers.close': 'Close',
  },

  ko: {
    // Header
    'header.timer': '00:00:00',
    'header.theme_tooltip': '테마 전환 (Ctrl+T)',
    'header.theme_dark': '다크',
    'header.theme_light': '라이트',
    'header.history': '지난회의검색',
    'header.settings': '설정',
    'header.history_tooltip': '회의 기록',
    'header.settings_tooltip': '설정',
    'header.more': '더보기',
    // Accessibility (dialogs, icon-only controls)
    'a11y.close': '닫기',
    'a11y.dialog': '대화상자',
    'a11y.resize_panels': '패널 크기 조절',
    'a11y.chat_model': '채팅 AI 모델',
    'a11y.attach_file': '파일 첨부 (.txt/.md 등)',

    // Transcript panel
    'panel.transcript': '녹취록',
    'panel.highlights': '하이라이트',
    'panel.correct': '교정',
    'panel.import': '녹취록 가져오기',
    'panel.export': '녹취록 내보내기',
    'transcript.empty': '녹음을 시작하면 여기에 회의록이 표시됩니다.',
    'transcript.empty_hint': '녹음 버튼 또는 Ctrl+R을 눌러 시작하세요.',
    'transcript.bookmark_tooltip': '북마크 (Ctrl+B)',
    'transcript.edit_tooltip': '편집',
    'transcript.delete_tooltip': '삭제',

    // AI panel
    'panel.ai': 'AI 분석',
    'panel.analyze': '즉시 분석',
    'panel.analysis_history': '히스토리',
    'panel.analysis_style': '분석 스타일',
    'panel.prompt_settings': 'AI 분석 설정',
    'analysis_edit.hint': '분석 편집 중 (Ctrl+S 저장, Esc 취소)',
    'analysis_edit.save': '저장',
    'analysis_edit.cancel': '취소',
    'block_edit.edit': '이 블록 편집',
    'block_edit.hint': 'Ctrl+S 저장 · Esc 취소',
    'block_edit.done': '저장',
    'block_edit.cancel': '취소',
    'block_memo.placeholder': '다음 분석을 위한 메모를 남겨주세요...',
    'block_memo.save': '메모 저장',
    'block_memo.cancel': '취소',
    'block_memo.remove': '메모 삭제',
    'ai.empty': 'AI 분석 결과가 여기에 표시됩니다.',
    'ai.empty_hint': '녹음 중 자동으로 분석이 실행됩니다.',
    'ai.waiting': '잠시만 기다려주세요...',
    'ai.waiting_hint': '대화가 {n}초쯤 쌓이면 자동으로 분석해요.',
    'ai.waiting_hint_chars': '대화가 {n}자쯤 쌓이면 자동으로 분석해요.',

    // Bottom bar
    'record.label': '녹음 시작',
    'record.stop': 'STOP',
    'record.meeting_active': '일시정지',
    'record.paused': '녹음 재개',
    'record.status_recording': '녹음 중...',
    'record.status_paused': '일시정지됨',
    'record.live_recording': '녹음 중',
    'record.live_paused': '일시정지됨',
    'record.live_aria': '녹음 상태',
    'record.status_stopped': '중지됨',
    'record.status_ended': '회의 종료됨 - 이어서 녹음하거나 새 세션을 시작하세요',
    'session.resumed': '녹음이 재개되었습니다',
    'meeting.end_short': '회의 종료',
    'bottom.more_controls': '더보기',
    'stt.engine_label': 'Web Speech',
    'stt.unsupported': 'Web Speech API가 지원되지 않습니다. Chrome 또는 Edge를 사용해주세요.',
    'stt.mic_permission_denied': '마이크 권한이 거부되었습니다. 마이크 접근을 허용해주세요.',
    'stt.no_mic_input': '마이크 입력이 감지되지 않습니다. 마이크를 확인해주세요.',
    'stt.restart_failed': '음성 인식이 예기치 않게 중단되었습니다. 녹음을 다시 시작해주세요.',
    'stt.network_timeout': '음성 인식 서버에 연결할 수 없습니다. 네트워크를 확인해주세요.',
    'stt.connection_failed': '음성 인식 연결이 끊겼어요. 자동으로 다시 연결하는 중이니 네트워크를 확인해 주세요.',
    'stt.reconnecting': '음성 인식 재연결 중…',
    'stt.recover_mic_hint': '마이크 연결이 끊겼어요. 다시 시도 버튼을 눌러 재개해 주세요.',
    'stt.recover_net_hint': '네트워크가 불안정해요. 와이파이·데이터를 확인하거나 다시 시도해 주세요.',
    'stt.retry_now': '지금 다시 시도',
    'stt.deepgram_key_missing': 'Deepgram API 키가 설정되지 않았습니다. Web Speech로 전환합니다.',
    'stt.fallback_webspeech': 'Web Speech API로 전환합니다.',
    'stt.mic_permission_denied_detail': '마이크 권한이 거부되었습니다. 주소창의 자물쇠 아이콘 → 사이트 설정 → 마이크 허용으로 변경한 후 페이지를 새로고침해주세요.',
    'stt.mic_not_found': '마이크를 찾을 수 없습니다. 마이크를 연결한 후 다시 시도해주세요.',
    'stt.kb_placeholder': '키보드의 마이크를 누르고 말씀하세요…',
    'stt.kb_send': '추가',
    'stt.kb_hint': '키보드 마이크로 말한 뒤 추가를 누르세요.',
    'stt.switch_to_keyboard': '음성 인식이 계속 실패합니다. 키보드 음성 입력으로 전환할까요?',
    'stt.switch_to_keyboard_action': '전환',
    'stt.on_device_active': '기기 내 인식이 활성화됨',
    'stt.high_accuracy': '고정확도 STT',
    'stt.high_accuracy_hint': 'OpenAI 실시간 전사로 전환합니다 (약 $0.003/분)',
    'stt.whisper_loading': 'Whisper 모델 로딩 중…',
    'stt.whisper_transcribing': '전사 중…',
    'privacy.badge': '비공개',
    'privacy.tooltip': '모든 데이터는 로컬에 저장됩니다. AI 분석은 Vertex AI 경유 (학습에 사용되지 않음).',
    'privacy.proxy_hint': 'Cloud AI 활성 — API 키 없이 사용 가능. 데이터는 AI 학습에 사용되지 않습니다.',
    'memo.placeholder.0': '녹취 수정, 메모, 의견을 입력하면 AI에 자동 반영! (Ctrl+M)',
    'memo.add': '추가',
    'meeting.end': '회의 종료',
    'meeting.resume': '이어서 녹음',
    'meeting.export': '내보내기',
    'meeting.new': '새 세션',

    // Settings
    'settings.title': '설정',
    'settings.api_keys': 'API 키',
    'settings.gemini_key': 'Gemini API 키 — Gemini 분석용',
    'settings.gemini_placeholder': 'API 키 입력',
    'settings.gemini_key_hint': '이 브라우저에만 암호화 없이 저장됩니다. 서버 프록시를 쓸 수 없거나 요청 한도에 걸린 경우 사용됩니다.',
    'settings.gemini_key_mode': 'Gemini 키 사용 방식',
    'settings.gemini_key_mode_proxy': '서버 프록시만 사용',
    'settings.gemini_key_mode_fallback': '프록시 우선, 개인 키는 대체용',
    'settings.gemini_key_mode_direct': '개인 키만 사용',
    'settings.gemini_key_test': '키 테스트',
    'settings.gemini_key_ok': '키가 확인되었습니다',
    'settings.gemini_key_invalid': '키가 거부되었습니다',
    'settings.ai_provider': 'AI 제공자',
    'settings.ai_provider_hint': 'Gemini는 별도 설정 없이 쓰거나 내 Gemini 키로 쓸 수 있어요. OpenAI는 내 OpenAI 키(또는 서버에서 제공하는 키)가 필요해요.',
    'settings.ai_provider_gemini': 'Google Gemini',
    'settings.ai_provider_openai': 'OpenAI (GPT)',
    'settings.openai_key': 'OpenAI API 키 — GPT 분석 + 고정확도 STT용',
    'settings.openai_key_hint': '고정확도 STT에 필요합니다 (sk-로 시작). 이 브라우저에만 암호화 없이 저장됩니다.',
    'status.title': '음성 인식 · AI 상태',
    'status.refresh': '새로고침',
    'status.chip_hint': '눌러서 음성 인식과 AI 상태 확인',
    'status.stt_title': '음성 인식 (STT)',
    'status.ai_title': 'AI 분석',
    'status.keys_title': 'API 키',
    'status.live': '동작 중',
    'status.engine': '엔진',
    'status.model': '모델',
    'status.auth': '키 / 접근',
    'status.provider': '제공자',
    'status.engine_cloud': '클라우드 고정확도 (OpenAI 실시간 전사)',
    'status.engine_whisper': '로컬 Whisper (브라우저)',
    'status.engine_webspeech': '브라우저 내장 (Web Speech)',
    'status.engine_webspeech_local': '브라우저 내장, 온디바이스',
    'status.engine_keyboard': '키보드 음성입력',
    'status.engine_native': '네이티브 앱 인식기',
    'status.model_browser': 'Google / OS 인식기 (무료)',
    'status.model_keyboard': '폰 키보드 받아쓰기 (무료)',
    'status.model_native': '기기 인식기 (무료)',
    'status.auth_personal': '개인 키 (설정에 입력한 키)',
    'status.auth_server': '서버 키 (Vercel)',
    'status.auth_none': '사용 가능한 키 없음',
    'status.auth_local': '로컬 실행, 키 불필요',
    'status.auth_free': '무료, 키 불필요',
    'status.tier_light': '가벼움',
    'status.tier_standard': '표준',
    'status.tier_heavy': '무거움 (직접 선택)',
    'status.task_correction': '문장 교정', 'status.task_title': '제목', 'status.task_metadata': '메타데이터', 'status.task_tags': '태그',
    'status.task_ocr': '명함 OCR', 'status.task_refine': '다듬기', 'status.task_prep': '회의 준비', 'status.task_prompt_adjuster': '프롬프트 미세조정',
    'status.task_chat': '채팅', 'status.task_analysis': '실시간 분석', 'status.task_compare': '프롬프트 비교', 'status.task_prompt_builder': '프롬프트 빌더',
    'status.task_deep_setup': '딥 셋업', 'status.task_minutes': '회의록', 'status.task_docs': '문서 생성',
    'status.key_gemini': 'Gemini 키 (Gemini 분석용)',
    'status.key_openai': 'OpenAI 키 (GPT 분석 + 고정확도 STT)',
    'status.key_server': '서버 OpenAI 키 (고정확도 STT용)',
    'status.key_set': '설정됨',
    'status.key_missing': '없음',
    'status.keys_note': '고정확도 음성 인식을 쓰려면 OpenAI 키가 필요해요. 아래 \'API 키\'에서 입력하세요.',
    'status.problem_cloud_no_key': '아직 OpenAI 키가 없어요. 아래 \'API 키\'에서 입력하면 고정확도 음성 인식을 쓸 수 있어요.',
    'status.problem_whisper_not_downloaded': 'Whisper 모델이 아직 다운로드되지 않았습니다 (설정 → 로컬 Whisper).',
    'status.problem_ai_no_key': 'AI를 쓸 수 없습니다: 서버에 AI 키가 설정되어 있지 않습니다.',
    'ai.refused': 'AI가 이 요청을 거절했습니다(안전 필터). 표현을 바꿔 다시 시도해 주세요.',
    'status.ai_key_hint': '배포 설정을 확인하세요.',
    'status.open_settings': '설정 열기',
    'status.close': '닫기',
    'status.advanced_info': '고급 정보',
    'status.summary_stt': '음성 인식: {label}',
    'status.summary_ai': 'AI: {provider}',
    'status.summary_keys': 'API 키: {keys}',
    'status.summary_key_server': '서버 제공',
    'status.summary_key_personal': '개인 키 설정됨',
    'status.summary_key_missing': '키 필요',
    'status.summary_key_none_needed': '필요 없음 (무료)',
    'status.chip_checking': '확인 중…',
    'status.chip_ready': '음성 인식 준비됨',
    'status.chip_live': '음성 인식 연결됨',
    'status.chip_problem': '음성 인식 문제',
    'status.summary_checking': '연결 상태를 확인하는 중입니다…',
    'status.summary_ok': '음성 인식과 AI 모두 서버를 통해 OpenAI로 정상 동작 중입니다.',
    'status.summary_problem': '확인이 필요합니다:',
    'status.problem_stt_fallback': '클라우드 음성 인식을 쓸 수 없어(서버 OpenAI 키 없음) 브라우저 내장 인식으로 대체합니다.',
    'status.problem_stt_blocked': '고정확도 음성 인식이 꺼졌습니다: OpenAI 크레딧이 소진됐거나 계속 실패합니다. 그동안 다른 음성 인식으로 기록합니다. 크레딧을 충전한 뒤 새로고침하면 다시 켜집니다.',
    'stt.cloud_no_key': '음성 인식을 쓸 수 없습니다: 서버에 OpenAI 키가 설정되어 있지 않습니다.',
    'stt.cloud_quota': '고정확도 음성 인식을 쓸 수 없어요: OpenAI 크레딧이 모두 소진됐습니다. 다른 음성 인식으로 바꿔서 계속 기록합니다.',
    'stt.cloud_failing': '고정확도 음성 인식이 계속 실패합니다({message}). 다른 음성 인식으로 바꿔서 계속 기록합니다.',
    // Android 앱 (네이티브 백그라운드 녹음)
    'android.battery_prompt': '화면이 꺼져도 녹음이 계속되려면 Meeting AI를 배터리 최적화에서 제외해야 해요. 그렇지 않으면 일부 휴대폰(삼성 등)이 잠시 뒤 백그라운드 녹음을 멈춥니다.',
    'android.battery_allow': '허용',
    'android.service_denied': '백그라운드 녹음을 시작하지 못했어요. 앱을 연 상태에서 다시 시도해 주세요.',
    'android.mic_busy': '다른 앱이 마이크를 쓰고 있어요. 마이크가 비면 녹음이 이어집니다.',
    'android.service_gap': '휴대폰이 배터리 절약을 위해 백그라운드 녹음을 잠시 멈췄어요. 지금부터 다시 녹음하지만 그 사이 내용은 빠졌을 수 있어요.',
    'stt.cloud_rate_limited': '고정확도 STT: 이 네트워크에서 세션이 너무 많습니다. 잠시 후 다시 시도하세요.',
    'stt.cloud_mic_unavailable': '고정확도 STT: 마이크를 쓸 수 없습니다 ({reason}).',
    'stt.cloud_error': '고정확도 STT: {message}',
    'settings.openai_key_test': '키 테스트',
    'settings.openai_key_ok': '키가 확인되었습니다',
    'settings.openai_key_invalid': '키가 거부되었습니다',
    'settings.model_tiers_hint': '가벼운 작업(교정, 제목, 채팅)은 라이트 모델을, 실시간 분석은 표준 모델을 사용합니다. 회의록과 문서에만 여기서 선택한 모델이 사용됩니다.',
    'settings.stt': 'STT 설정',
    'settings.language': '언어',
    'settings.lang_ko': '한국어',
    'settings.lang_en': '영어',
    'settings.lang_ja': '일본어',
    'settings.lang_zh': '중국어',
    'settings.ai_analysis': 'AI 분석',
    'settings.analysis_interval': '분석 주기:',
    'settings.token_strategy': '토큰 전략',
    'settings.strategy_smart': '스마트 (요약 + 최근)',
    'settings.strategy_full': '전체 회의록',
    'settings.recent_minutes': '최근 시간(분):',
    'settings.meeting_type': '회의 유형',
    'settings.preset_copilot': '대화 코치',
    'settings.preset_minutes': '회의록 정리',
    'settings.preset_learning': '강의 노트',
    'settings.preset_copilot_desc': '지금 뭘 말할지 알려드려요',
    'settings.preset_minutes_desc': '결정사항과 액션 아이템을 정리해요',
    'settings.preset_learning_desc': '핵심 개념과 복습 포인트를 잡아줘요',
    'settings.preset_copilot_fit': '클라이언트 미팅, 세일즈콜, 상담/컨설팅',
    'settings.preset_minutes_fit': '팀 회의, 주간 회의, 킥오프',
    'settings.preset_learning_fit': '강의, 세미나, 자문, 멘토링',
    'settings.preset_custom': '사용자 정의',
    'settings.meeting_context': '회의 배경',
    'settings.context_placeholder': '회의 배경, 목표, 참석자를 설명하세요...',
    'settings.analysis_prompt': '분석 프롬프트',
    'settings.prompt_placeholder': '사용자 정의 분석 프롬프트...',
    'settings.reset_prompt': '기본값으로 초기화',
    'settings.preset_section': '분석 프리셋',
    'settings.preset_section_hint': 'AI가 대화를 분석하는 방식을 선택하세요',
    'settings.custom_presets': '커스텀 프리셋',
    'settings.custom_types': '사용자 정의',
    'settings.custom_type_delete': '삭제',
    'settings.custom_presets_empty': '아직 커스텀 프리셋이 없습니다. AI로 만들어보세요!',
    'settings.add_custom_preset': '+ 새 프리셋 만들기',
    'settings.custom_preset_delete_confirm': '이 커스텀 프리셋을 삭제하시겠습니까?',
    'settings.custom_preset_deleted': '커스텀 프리셋이 삭제되었습니다!',
    'settings.preset_detail': '프리셋 상세',
    'settings.preset_analysis_prompt': '분석 프롬프트',
    'settings.preset_chat_prompt': '채팅 시스템 프롬프트',
    'settings.preset_save_changes': '변경사항 저장',
    'settings.preset_changes_saved': '프리셋 변경사항이 저장되었습니다!',
    'settings.chat_prompt': '챗 시스템 프롬프트',
    'settings.chat_prompt_placeholder': '사용자 정의 챗 시스템 프롬프트...',
    'settings.reset_chat_prompt': '기본값으로 초기화',
    'settings.correction_dict': '교정 사전',
    'settings.correction_dict_hint': '녹취록을 수정하면 자동으로 여기에 저장되어 AI 교정 시 참고됩니다.',
    'settings.correction_original': '원문 (STT)',
    'settings.correction_corrected': '교정문',
    'settings.correction_dict_open': '교정 사전 열기',
    'settings.correction_dict_search': '교정 항목 검색...',
    'settings.correction_dict_export': '내보내기',
    'settings.correction_dict_import': '가져오기',
    'settings.correction_dict_imported': '{count}개 항목을 가져왔습니다',
    'settings.correction_dict_import_error': '잘못된 파일 형식입니다',
    'settings.correction_dict_empty_export': '내보낼 항목이 없습니다',
    'settings.ui_language': 'UI 언어',
    'settings.ui_language_hint': '앱 화면에 표시되는 언어',
    'settings.ui_lang_auto': '자동 (브라우저)',
    'settings.ui_lang_en': 'English',
    'settings.ui_lang_ko': '한국어',
    'settings.stt_hint': '음성을 텍스트로 변환하는 설정',
    'settings.stt_language_hint': '회의에서 사용하는 언어',
    'settings.stt_engine': '음성 인식 엔진',
    'settings.stt_engine_hint': '자동은 가능한 최적 방식을 선택합니다. 브라우저는 이 탭의 Web Speech를 사용합니다. 키보드 음성 입력은 휴대폰 자체 받아쓰기를 사용합니다.',
    'settings.stt_engine_auto': '자동',
    'settings.stt_engine_webspeech': '브라우저 (Web Speech)',
    'settings.stt_engine_keyboard': '키보드 음성 입력 (휴대폰 자체 STT)',
    'settings.stt_engine_cloud': '클라우드 고정확도 (OpenAI)',
    'settings.stt_engine_whisper': '로컬 Whisper (브라우저)',
    'settings.stt_on_device': '기기 내 인식 우선',
    'settings.cloud_stt_model': '클라우드 STT 모델',
    'settings.cloud_stt_model_mini': '표준 (약 $0.003/분)',
    'settings.cloud_stt_model_full': '고정확도 (약 $0.006/분)',
    'settings.cloud_stt_hint': 'OpenAI 실시간 받아쓰기. 설정에 입력한 OpenAI 키(또는 서버 제공 키)를 사용해요. 1시간 회의 ≈ $0.18–0.36',
    'settings.whisper_model': 'Whisper 모델',
    'settings.whisper_download': '모델 다운로드',
    'settings.whisper_delete': '삭제',
    'settings.whisper_installed': '다운로드됨',
    'settings.whisper_not_installed': '미설치',
    'settings.whisper_unsupported': '이 브라우저는 지원하지 않습니다',
    'settings.whisper_hint': '브라우저에서 실행되는 로컬 모델. 한 번 내려받으면 오프라인에서도 동작하고 음성이 외부로 나가지 않습니다. 데스크톱 권장.',
    'settings.keep_awake': '녹음 중 화면 켜두기',
    'settings.keep_awake_hint': '녹음하는 동안 화면이 꺼지지 않도록 합니다.',
    'settings.ai_language': 'AI 분석 언어',
    'settings.ai_language_hint': 'AI가 분석 결과를 작성하는 언어',
    'settings.ai_lang_auto': '자동 (브라우저)',
    'settings.ai_lang_en': 'English',
    'settings.ai_lang_ko': '한국어',
    'settings.analysis_prompt_hint': 'AI에게 보내는 분석 지시문',
    'settings.prompt_preset_hint': '미리 만들어둔 지시문 템플릿',
    'settings.chat_prompt_hint': 'AI 채팅의 역할과 성격을 정하는 지시문',
    'settings.chat_presets_hint': '채팅창에 표시되는 빠른 질문 버튼',
    'settings.contacts_hint': '회의 참석자로 선택할 수 있는 인물 목록',
    'settings.locations_hint': '회의 장소로 선택할 수 있는 목록',
    'settings.location_name_required': '장소 이름을 먼저 입력하세요',
    'settings.location_freq_suffix': '회',
    'settings.location_edit_name': '장소 이름 수정:',
    'settings.location_edit_memo': '메모 수정:',
    'settings.location_add_memo': '메모 추가...',
    'settings.placeholder_location_memo': '메모 (선택)',
    'settings.search_locations': '장소 검색...',
    'settings.no_search_results': '검색 결과가 없습니다',
    'settings.click_to_edit': '클릭하여 수정',
    'settings.categories_hint': '회의 분류에 사용되는 태그',
    'settings.correction_dict_section_hint': '음성 인식 오류를 자동으로 고쳐주는 단어 목록',

    // Context popup
    'context.edit_text': '텍스트 편집',
    'context.bookmark': '북마크 토글',
    'context.delete': '삭제',

    // Export modal
    'export.title': '녹취록 내보내기',
    'export.txt_title': '일반 텍스트 (.txt)',
    'export.txt_desc': '대화 내용만 깔끔하게 저장합니다.\n문서 요약이나 텍스트 작업에 적합해요.',
    'export.srt_title': '시간 자막 (.srt)',
    'export.srt_desc': '타임코드(시간 정보)가 포함됩니다.\n영상 편집 및 자막 프로그램용입니다.',
    'export.txt': '녹취록',
    'export.srt': '자막 파일',
    'export.clipboard': '복사',
    'export.copied': '클립보드에 복사되었습니다!',
    'export.copy_fail': '복사에 실패했습니다',
    'export.generating': '생성 중...',

    // History modal
    'history.title': '회의 기록',
    'history.search': '제목, 장소, 녹취록, 요약, 채팅, 태그 검색...',
    'history.view': '보기',
    'history.export': '내보내기',
    'history.delete': '삭제',
    'history.no_meetings': '회의 기록이 없습니다.',
    'history.empty_title': '아직 저장된 회의가 없어요',
    'history.empty_desc': '새 세션을 시작하고 녹음을 마치면 여기에 자동으로 기록돼요.',
    'history.empty_cta': '새 세션 시작',
    'history.untitled': '제목 없는 회의',
    'history.interrupted': '미완료',
    'history.load': '불러오기',

    // Loaded meeting
    'loaded.banner': '불러옴: {title}',
    'loaded.save_title': '변경사항 저장',
    'loaded.save_desc': '이 회의가 수정되었습니다. 어떻게 하시겠습니까?',
    'loaded.overwrite': '원본에 덮어쓰기',
    'loaded.save_copy': '복사본으로 저장',
    'loaded.discard': '변경사항 버리기',
    'loaded.no_changes': '변경사항이 없습니다. 닫습니다.',
    'loaded.recording_block': '과거 회의가 로드된 상태에서는 녹음할 수 없습니다. 먼저 로드된 회의를 닫으세요.',
    'loaded.saved': '변경사항이 저장되었습니다.',
    'loaded.saved_copy': '새 복사본으로 저장되었습니다.',
    'loaded.discarded': '변경사항이 버려졌습니다.',
    'loaded.resume_recording': '▶ 이어서 녹음',
    'loaded.resume_confirm': '이 미팅에서 이어서 녹음할까요? 새로운 음성이 기존 대화록에 추가됩니다.',
    'loaded.resume_confirm_yes': '이어서 녹음',
    'loaded.resumed': '이전 미팅에서 이어서 녹음합니다.',

    // Analysis history modal
    'analysis_history.title': '분석 기록',
    'analysis_history.empty': '분석 기록이 없습니다.',
    'analysis_history.initial': '초기 분석',
    'analysis_history.add_memo': '메모 추가...',
    'analysis_history.memo_placeholder': '이 분석에 대한 메모를 작성하세요...',
    'analysis_history.view_detail': '상세 보기',

    // Highlights modal
    'highlights.title': '인박스',
    'highlights.all': '전체',
    'highlights.bookmarks': '북마크',
    'highlights.memos': '메모',
    'highlights.empty': '인박스가 비어있습니다.',
    'highlights.empty_guide': 'Ctrl+B로 중요 순간을 북마크하거나, Ctrl+M으로 메모를 남겨보세요.',
    'highlights.view_all': '전체 보기',
    'highlights.jump': '해당 줄로 이동',
    'highlights.search_placeholder': '인박스 검색...',
    'highlights.item_count': '{n}개 항목',
    'highlights.no_results': '결과 없음',

    // Meeting viewer
    'viewer.title': '회의 상세',
    'viewer.no_analysis': '분석 데이터가 없습니다.',
    'viewer.no_chat': '채팅 내역이 없습니다.',
    'viewer.meta_date': '날짜',
    'viewer.meta_duration': '시간',
    'viewer.meta_type': '유형',
    'viewer.meta_location': '장소',
    'viewer.meta_context': '맥락',
    'viewer.meta_tags': '태그',
    'viewer.chat_title': 'AI 채팅',
    'viewer.memo_badge': '메모',
    'viewer.load': '불러오기',
    'viewer.reanalyze': '재분석',
    'viewer.reanalyzing': '분석 중...',
    'viewer.reanalysis_done': '재분석이 완료되었습니다!',
    'viewer.back_to_list': '← 목록으로',
    'viewer.load_hint': '편집하려면 불러오기',
    'viewer.load_confirm': '현재 회의를 대체하고 이 회의를 불러옵니다. 계속하시겠습니까?',
    'viewer.prev': '이전 회의',
    'viewer.next': '다음 회의',
    'history.add_tag': '+ 태그',
    'history.enter_tag': '태그 입력:',

    // AI cards
    'card.summary': '요약',
    'card.context': '현재 맥락',
    'card.openQuestions': '미해결 질문',
    'card.actionItems': '실행 항목',
    'card.suggestions': 'AI 제안',
    'card.no_items': '아직 항목이 없습니다.',
    'card.no_data': '아직 데이터가 없습니다.',
    'card.expand': '확대',
    'card.toggle': '접기/펼치기',

    // Toast / messages
    'toast.no_api_key': 'Gemini API 키가 설정되지 않았습니다. 설정으로 이동하세요.',
    'toast.no_transcript': '분석할 회의록이 없습니다.',
    'toast.meeting_saved': '회의가 저장되었습니다.',
    'toast.generating_final_minutes': '최종 회의록 생성 중...',
    'toast.final_minutes_done': '최종 회의록이 생성되었습니다.',
    'toast.final_minutes_fail': '최종 회의록 생성 실패: ',
    'toast.meeting_deleted': '휴지통으로 이동했습니다.',
    'toast.line_deleted': '라인이 삭제되었습니다.',
    'toast.memo_deleted': '메모가 삭제되었습니다.',
    'toast.storage_high': '저장 공간이 부족합니다. 오래된 회의를 삭제해 주세요.',
    'toast.storage_usage': '저장 공간 사용량: {pct}%. 정리를 권장합니다.',
    'toast.record_fail': '녹음 시작 실패: ',
    'toast.analysis_fail': '분석 실패: ',
    'toast.rate_limit': 'API 요청 한도를 초과했습니다. 잠시 후 다시 시도해주세요.',
    'toast.slack_sent': 'Slack으로 전송 완료!',
    'toast.slack_fail': 'Slack 전송 실패: ',
    'toast.slack_no_url': 'Slack webhook URL이 설정되지 않았습니다.',
    'toast.correcting': 'AI가 회의록을 교정 중...',
    'toast.correction_done': '교정이 완료되었습니다.',
    'toast.meeting_resumed': '회의가 재개되었습니다.',
    'confirm.delete_meeting': '이 미팅을 삭제하시겠습니까?',

    // Trash
    'trash.undo': '되돌리기',
    'trash.title': '휴지통',
    'trash.empty': '휴지통이 비어있습니다.',
    'trash.restore': '복원',
    'trash.permanent_delete': '영구 삭제',
    'trash.confirm_permanent': '이 미팅을 영구 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.',
    'trash.restored': '미팅이 복원되었습니다.',
    'trash.permanently_deleted': '미팅이 영구 삭제되었습니다.',
    'trash.deleted_at': '{time} 삭제됨',
    'trash.select_all': '전체 선택',
    'trash.restore_selected': '{n}개 복원',
    'trash.selected_count': '{n}개 선택됨',

    // Markdown export
    'md.meeting_notes': '# 회의록',
    'md.date': '날짜',
    'md.duration': '소요 시간',
    'md.participants': '참석자',
    'md.transcript': '## 회의 내용',
    'md.memos': '## 메모',
    'md.summary': '## 요약',
    'md.action_items': '## 실행 항목',
    'md.open_questions': '## 미해결 질문',
    'md.suggestions': '## 제안',
    'md.meeting_summary': '# 회의 요약',
    'md.context': '## 맥락',
    'md.highlights_title': '# 인박스',
    'md.bookmarks': '## 북마크',
    'md.no_analysis': '# 분석 결과 없음',

    // Chat panel
    'panel.chat': 'AI 채팅',
    'chat.placeholder': '회의에 대해 AI에게 질문하세요...',
    'chat.send': '전송',
    'chat.empty': '회의에 대해 질문하거나, 인사이트를 추가하거나, 분석을 요청하세요.',
    'chat.error': '채팅 오류',
    'chat.file_attached': '파일 첨부됨: {name}',
    'chat.context_added': '맥락이 분석에 추가되었습니다.',
    'chat.memo_added': '메모가 추가되었습니다.',
    'chat.rerunning_analysis': '업데이트된 맥락으로 재분석 중...',
    'chat.rerun_queued': '지금 분석이 진행 중이에요. 끝나는 대로 업데이트된 맥락으로 한 번 더 분석합니다.',
    'toast.analysis_queued': '분석이 진행 중이라, 끝나는 대로 한 번 더 분석합니다.',
    'chat.waiting_hint': '진행 중인 회의에 대해 질문해보세요.',
    'chat.regenerate': '다시 생성',
    'chat.edit': '수정',
    'chat.file_unsupported': '지원되지 않는 파일 형식입니다. 텍스트 파일(.txt, .md, .json 등)을 사용해주세요.',
    'chat.faq_btn': '프롬프트',
    'chat.faq_search_placeholder': '프롬프트 검색...',
    'chat.faq_add_placeholder': '새 프롬프트 추가...',
    'chat.faq_empty': '저장된 프롬프트가 없습니다.',
    'chat.faq_no_match': '일치하는 프롬프트가 없습니다.',
    'chat.faq_save': '저장',
    'chat.suggestion_1': '지금까지 논의를 요약해줘',
    'chat.suggestion_2': '액션 아이템을 정리해줘',
    'chat.suggestion_3': '주요 결정사항이 뭐야?',
    'chat.suggestion_learning_1': '방금 개념 쉽게 다시 설명해줘',
    'chat.suggestion_learning_2': '이 부분 예시 들어줘',
    'chat.suggestion_learning_3': '시험에 나올 만한 포인트 정리해줘',
    'chat.suggestion_learning_4': '교수님께 할 질문 추천해줘',

    // Settings tabs
    'settings.tab_general': '일반',
    'settings.tab_analysis': '분석',
    'settings.trigger_title': '실시간 분석 트리거',
    'settings.trigger_auto': '녹음 중 자동으로 분석',
    'settings.trigger_chars': '새 녹취가 N자 쌓일 때마다 분석',
    'settings.trigger_unit': '자',
    'chat.answer_after_tool': '도구가 적용되었습니다. 이제 방금 질문에 텍스트로 직접 답해 주세요.',
    'settings.trigger_hint': '최소 5줄의 새 녹취도 필요합니다. 10분 동안 분석이 없었고 3줄 이상 쌓이면 그냥 실행됩니다. 값이 작을수록 자주 돌고 API 비용이 늘어납니다. 매 분석은 전체 녹취록과 직전 분석을 함께 보냅니다.',
    'settings.tab_chat': '채팅',
    'settings.tab_account': '계정',

    // Strategy descriptions
    'strategy.smart_desc': '이전 요약 + 최근 N분. 긴 회의에 최적. 토큰 적게 사용.',
    'strategy.full_desc': '전체 회의록 전송. 가장 정확하지만 토큰 많이 사용.',

    // History filters
    'history.filter_all': '모든 유형',
    'history.filter_date_from': '시작일',
    'history.filter_date_to': '종료일',

    // Context sources
    'context.direct': '직접 입력',
    'context.previous': '이전 회의',
    'context.file': '파일 (.txt/.md)',

    // Preset editing
    'preset.edit': '프롬프트 편집',
    'preset.save': '프리셋으로 저장',
    'preset.reset': '초기화',
    'preset.name_prompt': '프리셋 이름을 입력하세요:',

    // Prompt presets
    'settings.prompt_preset': '프롬프트 프리셋',
    'settings.prompt_preset_select': '프리셋 선택...',


    // Meeting prep
    'prep.title': '미팅 준비',
    'prep.wizard_type': '유형',
    'prep.wizard_agenda': '안건',
    'prep.wizard_attendees': '참석자',
    'prep.wizard_reference': '참조',
    'prep.wizard_files': '파일',
    'prep.btn_next': '다음 \u2192',
    'prep.btn_back': '\u2190 이전',
    'prep.participant_hint': '이름/직함 입력 후 스페이스 (예: 홍길동/부장)',
    'prep.file_guide': '참고 자료, 문서, 이전 세션 기록 등을 첨부하세요.',
    'prep.step_type': '어떤 상황인가요?',
    'prep.step_agenda': '오늘 안건은 무엇인가요?',
    'prep.step_time': '세션 시간은 얼마나 되나요?',
    'prep.step_attendees': '참석자를 선택해주세요',
    'prep.step_prompt': 'AI 분석에 특별 지시사항이 있나요?',
    'prep.step_standby': '세션 준비가 완료되었습니다!',
    'prep.type_copilot': '대화 코치',
    'prep.type_minutes': '회의록 정리',
    'prep.type_learning': '강의 노트',
    'prep.skip': '건너뛰기',
    'prep.use_default': '기본 사용',
    'prep.edit_prompt': '수정',
    'prep.no_limit': '제한 없음',
    'prep.minutes': '{n}분',
    'prep.start_meeting': '세션 시작',
    'prep.save_preset': '프리셋 저장',
    'prep.edit_settings': '설정 편집',
    'prep.add_memo': '메모 작성',
    'prep.summary_type': '유형',
    'prep.summary_agenda': '안건',
    'prep.summary_time': '시간',
    'prep.summary_attendees': '참석자',
    'prep.summary_prompt': 'AI 프롬프트',
    'prep.preset_name': '프리셋 이름을 입력하세요:',
    'prep.preset_saved': '프리셋이 저장되었습니다!',
    'prep.load_preset': '프리셋 불러오기',
    'prep.or_type': '또는 직접 입력...',
    'prep.type_names': '이름을 쉼표로 구분하여 입력...',
    'prep.confirm_attendees': '확인',
    'prep.form_title': '경청 준비',
    'prep.agenda_placeholder': '어떤 주제를 논의하나요?',
    'prep.reference_meeting': '이전 세션 참조',
    'prep.files_label': '파일 첨부',
    'prep.file_drop_hint': '파일을 드래그하거나 클릭하여 선택',
    'prep.notes_label': '메모',
    'prep.notes_placeholder': 'AI를 위한 추가 메모나 지시사항...',
    'prep.save_for_later': '나중에 시작',
    'prep.save_to_contacts': '인물 저장',
    'prep.scan_card': '스캔',
    'prep.scanning': '스캔 중...',
    'prep.scan_failed': '명함 스캔 실패',
    'prep.card_saved': '인물이 저장되었습니다!',
    'prep.prepared_meeting': '준비된 세션',
    'prep.n_participants': '참석자 {n}명',
    'prep.prepared_saved': '세션이 저장되었습니다!',
    'prep.camera_permission': '카메라 권한이 필요합니다',
    'prep.select_preset': '프리셋 선택...',
    'prep.delete_preset': '프리셋 삭제',
    'prep.type_copilot_desc': '지금 뭘 말할지 알려드려요',
    'prep.type_minutes_desc': '결정사항과 액션 아이템',
    'prep.type_learning_desc': '핵심 개념과 복습 포인트',
    'prep.type_copilot_tooltip': '6렌즈 분석, 추천 멘트, 톤 미러링, 논의 트래커',
    'prep.type_minutes_tooltip': '요약, 주요 논의, 결정 사항, 액션 아이템',
    'prep.type_learning_tooltip': '핵심 개념, 이해도 체크, 탐구 질문',
    'prep.agenda_goal': '목표는 무엇인가요?',
    'prep.agenda_goal_hint': '달성해야 할 목표...',
    'prep.agenda_context': '배경/맥락은?',
    'prep.agenda_context_hint': '관련 배경 정보...',
    'prep.agenda_topics': '주요 논의할 안건은?',
    'prep.agenda_topics_hint': '주요 안건을 나열해주세요...',
    'prep.agenda_outcomes': '기대하는 결론/결정사항은?',
    'prep.agenda_outcomes_hint': '예상되는 결정이나 결론...',
    'prep.photo_card': '사진',
    'prep.photo_upload': '이미지 파일 업로드',
    'prep.photo_camera': '카메라 촬영',
    'prep.find_reference': '이전 세션 찾기',
    'prep.ref_search_title': '이전 세션 찾기',
    'prep.ref_search_placeholder': '제목, 태그, 참석자 검색...',
    'prep.ref_confirm': '선택',
    'prep.ref_suggest_loading': '안건 제안 생성 중...',
    'prep.ref_suggest_label': '후속 안건 제안:',
    'prep.ref_viewer_transcript': '회의록',
    'prep.ref_viewer_analysis': 'AI 분석',
    'prep.ref_no_transcript': '회의록이 없습니다.',
    'prep.ref_no_analysis': '분석 내용이 없습니다.',
    'prep.ref_participants_more': '외 {n}명',
    'prep.recent_attendees': '최근 참석자',
    'prep.group_all': '전체',
    'prep.contact_search': '인물 검색...',
    'prep.group_select_all': '전체 선택',
    'prep.add_attendee': '+ 추가',
    'prep.ocr_attendee': '📷 사진 OCR',
    'prep.add_new_contact': '새 인물 추가',
    'prep.new_contact_hint': '이름/직함 입력 후 엔터 (예: 홍길동/부장)',
    'prep.no_group': '그룹 없음',
    'prep.ocr_title': '명함 OCR',
    'prep.ocr_capture': '촬영',
    'prep.ocr_result': 'OCR 결과 — 수정 후 추가하세요',
    'prep.ocr_confirm': '인물 추가',
    'prep.ocr_retry': '다시 시도',
    'prep.manage_group': '그룹 관리',
    'prep.group_name_hint': '그룹 이름...',
    'prep.save_group': '저장',
    'prep.delete_group': '삭제',
    'prep.no_contacts': '등록된 인물이 없습니다. 추가해보세요!',
    'prep.group_created': '그룹이 생성되었습니다!',
    'prep.group_saved': '그룹이 저장되었습니다!',
    'prep.group_deleted': '그룹이 삭제되었습니다!',
    'prep.contact_added': '인물이 추가되었습니다!',

    // People (인물 목록)
    'contacts.title': '인물 목록',
    'contacts.search': '인물 검색...',
    'contacts.add': '인물 추가',
    'contacts.name': '이름',
    'contacts.company': '소속',
    'contacts.no_contacts': '연락처가 없습니다.',
    'contacts.save': '저장',
    'contacts.cancel': '취소',


    // Analyze cooldown
    'toast.analyze_cooldown': '잠시 후 다시 분석해주세요.',
    'demo.loaded': '데모 데이터를 불러왔어요 — 대화 기록 65줄',
    'demo.loaded2': '데모 2를 불러왔어요 — 확장된 대화 기록 (115줄, 약 90분)',

    // 세션 시작
    'meeting.quick_start_title': '새 세션 시작',
    'meeting.launcher_record': '바로 녹음 시작',
    'meeting.setup_options_title': '또는 설정하고 시작하기',
    'meeting.quick_start': '빠른 시작',
    'meeting.quick_start_desc': 'AI와 대화로 회의 목적 설정',
    'meeting.meeting_prep': '경청 준비',
    'meeting.meeting_prep_desc': '단계별 깊은 세팅',
    'meeting.meeting_search': '세션 검색',
    'meeting.meeting_search_desc': '지난 세션 기록을 찾아봅니다',
    'meeting.preset_start': '프리셋',
    'meeting.preset_start_desc': '저장된 프리셋으로 시작',
    'meeting.no_presets': '저장된 프리셋이 없어요',
    // 시작 화면 (launcher.js / quick-start.js)
    'start.history': '기록',
    'start.mic_check': '마이크 점검',
    'start.mic_checking': '마이크·24kHz STT 확인 중…',
    'start.mic_check_ok': '정상 · {khz}kHz · {level} · {cloud}',
    'start.mic_check_fail': '마이크 확인 실패 ({reason}) — 브라우저 권한을 확인해 주세요',
    'start.mic_signal_ok': '입력 감지됨',
    'start.mic_signal_quiet': '소리 작음(가까이 말해 주세요)',
    'start.mic_cloud_ok': '클라우드 STT 준비됨',
    'start.mic_cloud_fallback': '기본 STT 사용',
    'start.mode_auto': '자동 (Auto)',
    'start.mode_auto_short': '자동',
    'start.mode_auto_desc': '고민 없이 바로 시작하세요. AI가 강의·회의·1:1을 자동 파악해 정리합니다.',
    'start.mode_preset': '상황 선택',
    'start.mode_deep': '심층 도움',
    'start.mode_deep_desc': 'AI가 이번 세션에서 무엇을 집중해서 도와줄지 고르세요.',
    'start.quick_goal_placeholder': '오늘 뭘 도와줄까요? (선택, 한 줄 입력)',
    'start.deep_base_label': '기본 상황',
    'start.deep_goals_label': 'AI가 뭘 도와줬으면 좋겠나요?',
    'start.deep_custom_placeholder': '구체적인 요청 (예: 견적 조건 비교, 리스크 짚어줘)',
    'start.deep_save_preset': '이 조합 프리셋 저장',
    'start.deep_save_prompt': '저장할 프리셋 이름을 입력하세요',
    'start.deep_select_first': '도움 항목을 하나 이상 고르거나 요청을 입력해 주세요.',
    'start.deep_full_setup': '참석자·자료 더 넣기 →',
    'start.goal_applied': '이번 세션 도움 방향이 반영되었습니다.',
    'start.help_drawer_label': '뭘 도와줄까요? (선택)',
    'start.help_drawer_selected': '도움 요청',
    'start.settings': '설정',
    'start.presets_label': '세션 종류',
    'start.record': '녹음 시작',
    'start.record_title': '녹음 시작 (Enter) · 1/2/3으로 종류 선택',
    'start.recent': '최근',
    'start.recent_empty': '저장한 기록이 여기에 보여요',
    'start.add_preset': 'AI와 프리셋 만들기',
    'start.my_preset': '내 프리셋',
    'start.custom_hint': '길게 눌러 수정·삭제',
    'start.edit': '수정',
    'start.delete': '삭제',
    'start.delete_confirm': '“{name}” 프리셋을 삭제할까요?',
    'start.deleted': '프리셋을 삭제했어요',
    'start.edit_title': '프리셋 수정',
    'start.field_name': '이름',
    'start.field_desc': '한 줄 설명',
    'start.field_chips': '채팅 추천 질문 (한 줄에 하나)',
    'start.field_prompt': '실시간 분석 지시문',
    'start.saved': '프리셋을 저장했어요',
    'qp.applied': '“{name}”(으)로 시작했어요',
    // 녹음 중 종류 바꾸기
    'session_type.aria': '세션 종류: {name}. 눌러서 바꾸기',
    'session_type.title': '종류 바꾸기',
    'session_type.hint': '지금까지 녹음한 전체 내용을 새 종류로 다시 분석하고, 끝나면 그 종류의 문서를 만들어요.',
    'session_type.switched': '“{name}”(으)로 바꿨어요',
    // 최종 문서 형식
    'doc_kind.label': '형식',
    'doc_kind.lecture': '강의 노트',
    'doc_kind.meeting': '회의록',
    'doc_kind.conversation': '대화 노트',
    'doc_kind.regen_confirm': '{name}(으)로 다시 만들까요? 지금 버전은 이전 버전에 남아요.',
    'doc_kind.remake': '다시 만들기',
    'settings.preset_conversation': '대화 노트',
    'meeting.ai_setup': '빠른 시작',
    'meeting.ai_setup_desc': 'AI가 상황에 맞게 설정',
    'meeting.deep_setup': '회의 사전 준비',
    'meeting.deep_setup_desc': '참석자·자료·안건을 미리 입력',
    'pb.title': 'AI와 프리셋 만들기',
    'pb.input_placeholder': '어떤 상황인지 알려주세요...',
    'pb.back_to_chat': '← 대화로 돌아가기',
    'pb.save_preset': '💾 프리셋 저장',
    'pb.start': '▶ 저장하고 시작',
    'pb.greeting': '오늘 어떤 대화에 들어가세요?\n제가 옆에서 놓치는 거 잡아드릴게요 💪\n\n상황만 간단히 알려주세요!',
    'pb.or_describe': '또는 직접 설명해주세요:',
    'pb.generating': '설정을 준비하고 있어요...',
    'pb.saved': '프리셋으로 저장되었습니다!',
    'pb.quick_make': '이대로 만들기',
    'pb.quick_make_msg': '좋아요, 이대로 만들어 주세요.',
    'pb.no_api': 'AI 프록시를 사용할 수 없습니다. 설정을 확인하세요.',
    'pb.card_name': '프리셋 이름',
    'pb.card_description': '설명',
    'pb.card_analysis': '분석 프롬프트',
    'pb.card_chat': 'AI 채팅 역할',
    'pb.card_presets': '추천 질문',
    'pb.card_memo': '메모 가이드',
    'pb.card_context': '상황 배경',
    'pb.chip_work': '업무 미팅',
    'pb.chip_consult': '상담/컨설팅',
    'pb.chip_present': '발표/면접 연습',
    'pb.chip_brainstorm': '브레인스토밍',
    'pb.chip_learn': '배움/강의',

    // Document Generator
    'dg.button_label': 'AI 문서',
    'dg.title': 'AI 문서 생성기',
    'dg.input_placeholder': '어떤 문서를 만들어 드릴까요?',
    'dg.greeting': '이 미팅을 바탕으로 어떤 문서를 만들어 드릴까요?\n\n예를 들어:\n• "제안서 초안 만들어줘"\n• "이메일 드래프트 써줘"\n• "보고서로 정리해줘"\n\n어떤 형식이든 말씀만 하세요!',
    'dg.chip_email': '이메일',
    'dg.chip_proposal': '제안서',
    'dg.chip_report': '보고서',
    'dg.chip_action_list': '액션리스트',
    'dg.chip_summary_mail': '요약 메일',
    'dg.chip_followup': '후속 메일',
    'dg.back_to_chat': '← 대화로 돌아가기',
    'dg.new_doc': '+ 새 문서',
    'dg.copy': '복사',
    'dg.copied': '복사되었습니다!',
    'dg.download_md': 'MD',
    'dg.download_docx': 'Word',
    'dg.download_pdf': 'PDF',
    'dg.save': '저장',
    'dg.saved': '문서가 저장되었습니다!',
    'dg.no_api': 'AI 프록시를 사용할 수 없습니다. 설정을 확인하세요.',
    'dg.no_meeting': '미팅 데이터가 없습니다.',

    // Deep Setup
    'ds.title': '경청 준비',
    'ds.step1': '기본 정보',
    'ds.step2': '맥락',
    'ds.step3': 'AI 설정',
    'ds.step4': '준비 완료',
    'ds.step3_files': '파일',
    'ds.step4_ai': 'AI 설정',
    'ds.step5_ready': '준비 완료',
    'ds.step1_desc': '미팅 기본 정보를 입력하세요.',
    'ds.step2_desc': '한줄 설명, 참고 미팅, 파일을 추가하세요.',
    'ds.step2_skip': '건너뛰기',
    'ds.step3_greeting': '입력하신 내용을 분석하고 있어요...',
    'ds.step4_greeting': '입력하신 내용을 분석하고 있어요...',
    'ds.step3_context_card': 'AI가 파악한 정보',
    'ds.step4_title': '준비 완료!',
    'ds.step5_title': '준비 완료!',
    'ds.btn_start': '▶ 시작',
    'ds.btn_save_preset': '💾 프리셋 저장',
    'ds.btn_edit': '← 수정',
    'ds.chip_skip': '없어요',
    'ds.summary_situation': '상황',
    'ds.summary_attendees': '참석자',
    'ds.summary_focus': '집중 포인트',
    'ds.summary_datetime': '일시',
    'ds.summary_location': '장소',
    'ds.summary_description': '설명',
    'ds.summary_links': '연결된 미팅',
    'ds.datetime': '날짜 · 시간',
    'ds.location': '장소',
    'ds.location_placeholder': '장소 검색 또는 입력',
    'ds.attendees': '참석자',
    'ds.description': '한줄 설명',
    'ds.description_placeholder': '이 미팅의 목적이나 주제는?',
    'ds.ref_meetings': '참고 미팅',
    'ds.files': '파일 첨부',
    // Meeting Links
    'link.title': '연결된 미팅',
    'link.add': '+ 연결',
    'link.search_placeholder': '연결할 미팅 검색...',
    'link.empty': '연결된 미팅 없음',
    'link.unlink_confirm': '이 미팅 연결을 해제할까요?',

    // Analysis Style Modal
    'panel.analysis_style': '분석 스타일 변경',
    'asm.title': '분석 스타일 변경',
    'asm.presets_title': '저장된 분석 스타일',
    'asm.presets_desc': '기본 스타일과 커스텀 스타일을 전환합니다',
    'asm.save_style': '이 스타일 저장',
    'asm.ai_chat_label': 'AI와 분석 방향 바꾸기',
    'asm.ai_chat_desc': '지금 분석이 마음에 안 드세요?',
    'asm.history_label': '분석 히스토리',
    'asm.history_desc': '이전 분석 결과를 탐색합니다',
    'asm.saved_styles': '저장한 스타일',
    'asm.history_empty': '아직 분석 결과가 없습니다',
    'asm.builtin_styles': '기본 스타일',
    'asm.confirm_delete': '이 분석 스타일을 삭제할까요?',
    'asm.save_title': '이 분석 스타일 저장',
    'panel.copy_md_title': '마크다운으로 복사',
    'panel.analyze_title': '지금 분석',

    // Prompt Adjuster
    'panel.prompt_adjust': '분석 스타일 변경',
    'pa.title': '분석 스타일 변경',
    'pa.input_placeholder': '예: 핵심만 간결하게, 액션아이템 위주로...',
    'pa.greeting': '지금 AI 분석 결과가 어떤 부분이 마음에 안 드시나요?\n예를 들어 "너무 길어", "핵심만 보고 싶어", "감정 분석도 넣어줘" 등 자유롭게 말씀해주세요!',
    'pa.saved': '프롬프트가 업데이트되었습니다!',
    'pa.reanalyzing': '업데이트된 프롬프트로 재분석 중...',
    'sh.title': '스타일 이력',
    'sh.current': '현재 스타일',
    'sh.view_full': '전체 프롬프트 보기',
    'sh.empty': '아직 스타일 변경 이력이 없습니다.',
    'sh.restore': '복원',
    'sh.restore_reanalyze': '복원 + 재분석',
    'sh.view': '프롬프트 보기',
    'sh.delete': '삭제',
    'sh.clear_all': '전체 이력 삭제',
    // UX: in-app dialogs (ui/dialogs.js)
    'sh.clear_all_confirm': '모든 이력을 삭제하시겠습니까?',
    'sh.view_btn': '보기',
    'sh.restored': '"{label}" 스타일로 복원했습니다',
    'dialog.ok': '확인',
    'dialog.cancel': '취소',
    'dialog.delete': '삭제',
    'dialog.save': '저장',
    'dialog.load': '불러오기',
    'dialog.resume': '이어서 녹음',
    'dialog.send': '전송',
    'dialog.reset': '초기화',
    'dialog.add': '추가',
    'auth.login_failed_title': '로그인 실패',
    'auth.login_failed': '로그인하지 못했습니다: {msg}',
    'sh.back': '뒤로',
    'preset_save.name_placeholder': '프리셋 이름',
    'preset_save.desc_placeholder': '간단한 설명 (선택)',
    'preset_save.save': '저장',
    'preset_save.cancel': '취소',
    'preset_save.success': '프리셋으로 저장되었습니다!',
    'preset_save.name_required': '이름을 입력해주세요',
    'preset_save.btn_tooltip': '프리셋으로 저장',
    'toast.recording_started': '녹음이 시작되었습니다. 말씀하시면 자동으로 기록됩니다.',
    'toast.wake_lock_failed': '이 기기에서는 화면 켜짐 유지를 자동으로 설정할 수 없어요. 녹음이 끊기지 않도록 화면을 켜 두세요.',
    'toast.gemini_fallback_active': '개인 Gemini 키를 사용 중입니다',
    'toast.ai_unavailable': 'AI를 사용할 수 없습니다: 서버에 OpenAI 키가 설정되어 있지 않습니다',
    'transcript.connecting': '음성 서비스 연결 중...',
    'transcript.connecting_hint': '모바일 네트워크에서는 잠시 시간이 걸릴 수 있습니다.',
    'transcript.waiting': '음성을 인식하고 있습니다...',
    'transcript.waiting_hint': '말씀하시면 자동으로 기록됩니다.',
    'transcript.idle': '녹음 대기 중',
    'transcript.idle_hint': '녹음 버튼을 눌러 시작하세요.',
    'ai.idle': '세션 대기 중',
    'ai.idle_hint': '녹음을 시작하면 AI 분석이 활성화됩니다.',
    'chat.idle': '채팅 준비 완료',
    'chat.idle_hint': '세션을 시작하면 AI에게 질문할 수 있습니다.',
    'stt.connected': '음성 서비스에 연결되었습니다.',
    'stt.reconnected': '음성 서비스에 다시 연결되었습니다.',

    // End Meeting Modal
    'end_meeting.title': '회의 저장',
    'end_meeting.edit_title': '회의 정보 수정',
    'end_meeting.edit_info_btn': '저장정보',
    'end_meeting.meeting_title': '회의 제목',
    'end_meeting.tags': '태그',
    'end_meeting.categories': '카테고리',
    'end_meeting.importance': '중요도',
    'end_meeting.participants': '참석자',
    'end_meeting.location': '장소',
    'end_meeting.location_placeholder': '장소 검색 또는 추가...',
    'end_meeting.recent_locations': '최근 사용',
    'end_meeting.all_locations': '전체 장소',
    'end_meeting.add_location': '추가',
    'end_meeting.datetime': '회의 일시',
    'end_meeting.export_minutes': '회의록 내보내기',
    'end_meeting.view_minutes': '회의록 보기',
    'end_meeting.export_transcript': '녹취록 내보내기',
    'end_meeting.export_generating': '회의록 작성 중',
    'end_meeting.generate_minutes': '회의록 생성하기',
    'end_meeting.save': '저장',
    'end_meeting.save_and_generate': '저장하고 회의록 만들기',
    'end_meeting.more_details': '일시 · 장소 · 참석자 · 태그',
    'end_meeting.cancel': '취소',
    'end_meeting.title_hint': 'AI 추천 제목을 선택하거나 직접 입력하세요',
    'end_meeting.title_generating': '제목 추천 중...',
    'end_meeting.title_error': '제목 추천에 실패했습니다',
    'end_meeting.retry': '다시 시도',
    'end_meeting.tags_generating': '태그 추천 중...',
    'end_meeting.tags_error': '태그 추천에 실패했습니다',
    'end_meeting.title_placeholder': '회의 제목을 입력하세요',
    'end_meeting.add_tag': '태그 추가...',
    'end_meeting.add_participant': '이름 추가...',
    'end_meeting.search_participant': '이름 검색...',
    'end_meeting.tab_search': '검색',
    'end_meeting.tab_register': '등록',
    'end_meeting.participant_title': '직급',
    'end_meeting.no_participants': '등록된 인물이 없습니다.',
    'end_meeting.contacts': '인물 목록',
    'end_meeting.recent_tags': '최근 사용',
    'minutes_model.title': 'AI 모델 선택',
    'end_meeting.flash_desc': '빠르고 가벼운 요약',
    'end_meeting.pro_desc': '상세하고 정교한 회의록',
    'end_meeting.minutes_quality': '회의록 품질',
    'end_meeting.generating_minutes': '회의록 생성 중...',
    'end_meeting.close_background': '닫기 (백그라운드 계속)',
    'end_meeting.minutes_complete': '회의록 완성!',
    'end_meeting.minutes_error': '회의록 생성 실패',
    'end_meeting.close': '닫기',
    'end_meeting.saving': '저장 중...',
    'end_meeting.correcting': '받아쓰기 교정 중... ({done}/{total})',
    'end_meeting.edit_saved': '회의 정보가 수정되었습니다!',
    'end_meeting.last_modified': '마지막 수정',
    'end_meeting.save_complete': '회의가 저장되었습니다!',
    'end_meeting.post_view_minutes': '회의록 보기',
    'end_meeting.post_export': '내보내기',
    'end_meeting.post_edit': '정보 수정',
    'end_meeting.post_resume': '이어서 녹음',
    'end_meeting.post_new': '새 회의',
    'end_meeting.post_close': '닫기',

    // Minutes Generation Modal
    'minutes.select_quality': '회의록 품질 선택',
    'minutes.flash_desc': '요약 회의록',
    'minutes.flash_sub': '핵심만 빠르게',
    'minutes.pro_desc': '심층 회의록',
    'minutes.pro_sub': '놓친 맥락까지 잡아냅니다',
    'minutes.pro_usage': '이번 달 {n}회 사용',
    'minutes.skip': '회의록 생략',
    'minutes_preview.title': '회의록',
    'minutes_preview.prompt_edit': '회의록 스타일 변경',
    'minutes_preview.export': '내보내기',
    'minutes_preview.prev_versions': '이전 버전',
    'minutes_preview.version_restore': '복원',
    'minutes_preview.prompt_reference': '회의록 스타일 참고',
    'minutes_preview.prompt_reference_hint': '참고할 회의록을 붙여넣으세요. 유사한 형식으로 작성해 드립니다.',
    'minutes_preview.prompt_base': '기본 프롬프트 변경',
    'minutes_preview.prompt_instruction': '사용자 지시문 추가',
    'minutes_preview.prompt_instruction_hint': '예: "핵심 결정사항 위주로 정리해줘", "참석자별 액션 아이템을 표로 만들어줘"',
    'minutes_preview.save_preset': '프리셋 저장',
    'minutes_preview.delete_preset': '삭제',
    'minutes_preview.preset_delete_confirm': '이 프리셋을 삭제하시겠습니까?',
    'minutes_preview.preset_deleted': '프리셋 삭제됨',
    'minutes_preview.preset_name': '프리셋 이름:',
    'minutes_preview.preset_saved': '프리셋 저장됨',
    'minutes_preview.preset_select': '프리셋 선택',
    'minutes_preview.reset_default': '기본값',
    'minutes_preview.apply': '적용',
    'minutes_preview.more_detail': '더 자세히',
    'minutes_preview.summarize': '요약',
    'minutes_preview.custom_placeholder': '지시사항 입력...',
    'minutes_preview.section_refined': '섹션 업데이트됨',
    'minutes_preview.section_refine_fail': '섹션 수정 실패:',
    'minutes_preview.regenerate': '회의록 재생성',
    'minutes_preview.regen_confirm': '확인',
    'minutes_preview.regen_title': '회의록 재생성',
    'minutes_preview.regen_confirm': '회의록을 다시 생성할까요? 지금 버전은 버전 기록에 남습니다.',
    'minutes_preview.regen_flash_desc': '빠르고 가벼운 생성',
    'minutes_preview.regen_pro_desc': '정밀하고 상세한 분석',
    'minutes_preview.generated_with': '최종 모델로 생성됨',
    'toast.minutes_generating_bg': '회의록을 백그라운드에서 작성 중입니다',
    'toast.minutes_still_generating': '아직 작성 중입니다',

    // Panel inbox
    'panel.inbox': '인박스',

    // Settings Data tab
    'settings.tab_data': '데이터',
    'settings.participants': '참석자',
    'settings.contacts_title': '인물 목록',
    'settings.contacts_tab_add': '추가',
    'settings.contacts_tab_search': '검색',
    'settings.scan_card': '명함 스캔',
    'settings.scan_card_btn': '명함 스캔',
    'settings.drop_card_hint': '또는 아래 버튼으로 업로드',
    'settings.card_queue_waiting': '대기 중...',
    'settings.card_queue_processing': '스캔 중...',
    'settings.card_queue_done': '스캔 완료',
    'settings.card_queue_error': '실패',
    'settings.card_queue_saved': '저장됨!',
    'settings.card_save_all': '모두 저장',
    'settings.contacts_import': '인물 가져오기',
    'settings.export_csv': '인물 내보내기',
    'settings.contacts_imported': '명 가져옴',
    'settings.starred_only': '즐겨찾기만 보기',
    'settings.placeholder_title': '직함/직급',
    'settings.locations': '장소',
    'settings.categories': '카테고리',
    'settings.add': '추가',
    'settings.no_items': '항목이 없습니다.',
    'settings.placeholder_name': '이름',
    'settings.placeholder_company': '회사',
    'settings.placeholder_location': '장소 이름',
    'settings.placeholder_category': '카테고리 이름',
    'settings.category_hint_placeholder': '이 카테고리의 AI 힌트 (선택사항)',
    'settings.open_contacts': '인물 관리',
    'settings.open_locations': '장소 관리',
    'settings.open_categories': '카테고리 관리',
    'settings.search_contacts': '인물 검색...',
    'settings.search_filter_all': '전체',
    'settings.click_to_edit_detail': '클릭하여 편집',
    'settings.toggle_star': '즐겨찾기 토글',
    'settings.drop_card_image': '명함 이미지를 여기에 드롭하세요',
    'settings.add_contacts_from_group': '인물 추가',

    // History filters
    'history.filter_all_categories': '모든 카테고리',
    'history.filter_all_ratings': '모든 별점',
    'history.filter_tag': '태그로 필터...',

    // Sort options
    'history.sort_newest': '최신순',
    'history.sort_oldest': '오래된순',
    'history.sort_rating': '높은 평점순',
    'history.sort_duration': '긴 시간순',
    'history.sort_title': '제목 가나다순',

    // Relative time
    'history.time_just_now': '방금 전',
    'history.time_minutes_ago': '{n}분 전',
    'history.time_hours_ago': '{n}시간 전',
    'history.time_days_ago': '{n}일 전',
    'history.time_weeks_ago': '{n}주 전',
    'history.time_months_ago': '{n}개월 전',

    // Group headers
    'history.group_today': '오늘',
    'history.group_yesterday': '어제',
    'history.group_this_week': '이번 주',
    'history.group_this_month': '이번 달',
    'history.group_older': '이전',

    // Meeting title placeholder
    'meeting.title_placeholder': '회의 제목...',

    // Chat presets
    'settings.chat_presets': '채팅 프리셋 질문',
    'settings.chat_preset_placeholder': '프리셋 질문 입력...',
    'settings.reset_defaults': '기본값 복원',

    // Settings footer & modal
    'settings.save_settings': '저장',
    'settings.close': '닫기',
    'settings.reset_all': '전체 초기화',
    'settings.danger_zone_title': '위험 구역',
    'settings.danger_zone_hint': '모든 설정을 기본값으로 되돌립니다. 회의 기록은 그대로 남습니다. 이 작업은 되돌릴 수 없습니다.',
    'settings.meeting_language': '회의 언어',
    'settings.data_title': '데이터',
    'settings.backup_export': '백업 내보내기',
    'settings.backup_import': '백업에서 복원',
    'settings.backup_hint': '모든 회의·사람·장소·프리셋·설정을 JSON 파일 하나로 저장합니다. 녹음 파일은 포함되지 않습니다.',
    'settings.backup_exported': '백업을 저장했습니다 (회의 {n}개).',
    'settings.backup_invalid': 'Meeting AI 백업 파일이 아닙니다.',
    'settings.backup_error': '백업 처리에 실패했습니다. 다시 시도하세요.',
    'settings.backup_import_confirm': '현재 회의와 설정을 모두 이 백업으로 바꿀까요? 페이지가 새로고침됩니다.',
    'settings.chat_custom': 'AI 채팅 맞춤 설정',
    'settings.account_title': '계정 · 동기화',
    'settings.manual_sync': '지금 동기화',
    'settings.unsaved_changes': '저장되지 않은 변경사항',
    'settings.unsaved_modal_text': '저장되지 않은 변경사항이 있습니다. 어떻게 하시겠습니까?',
    'settings.save_and_close': '저장',
    'settings.discard': '저장 안 함',
    'settings.cancel': '취소',
    'settings.saved': '설정이 저장되었습니다.',
    'settings.reset_confirm': '모든 설정을 기본값으로 초기화하시겠습니까? 이 작업은 되돌릴 수 없습니다.',
    'settings.reset_done': '모든 설정이 기본값으로 초기화되었습니다.',

    // Copy & Compare
    'panel.copy_md': '복사',
    'panel.compare': '비교',
    'toast.copied_md': '마크다운으로 복사됨!',
    'toast.empty_meeting': '저장할 내용이 없습니다 — 아직 녹음, 메모, 채팅이 없어요.',
    'toast.empty_ended': '빈 세션을 종료했습니다.',
    'empty_end.title': '인식된 대화 내용이 없어요',
    'empty_end.desc': '녹음된 오디오 파일이 남아 있습니다. 어떻게 할까요?',
    'empty_end.retry_transcribe': '오디오로 다시 텍스트 변환',
    'empty_end.transcribing': '오디오 변환 중…',
    'empty_end.keep_audio': '오디오만 보관',
    'empty_end.discard': '그냥 종료 (삭제)',
    'empty_end.audio_saved': '오디오 녹음이 보관되었습니다.',

    'end_meeting.stat_duration': '녹음 시간',
    'end_meeting.stat_transcript': '트랜스크립트',
    'end_meeting.stat_bookmarks': '북마크',
    'end_meeting.stat_memos': '메모',
    'end_meeting.stat_analyses': 'AI 분석',
    'end_meeting.stat_chats': '채팅',

    // End meeting confirmation (30min+)
    'end_confirm.message': '회의를 종료하시겠습니까?',
    'end_confirm.stats': '{duration} · 트랜스크립트 {lines}줄',
    'end_confirm.cancel': '취소',
    'end_confirm.confirm': '종료',
    'discard.button': '저장하지 않고 취소',
    'discard.title': '이 회의를 저장하지 않고 취소할까요?',
    'discard.warning': '지금까지의 녹취·메모·분석·녹음이 저장되지 않고 사라집니다. 되돌릴 수 없습니다.',
    'discard.stats': '녹취 {lines}줄 · 메모 {memos}개',
    'discard.cancel': '유지',
    'discard.confirm': '취소하고 삭제',
    'toast.meeting_discarded': '회의를 취소했습니다. 저장된 내용은 없습니다.',

    // Draft recovery
    'draft.recovery_message': '저장되지 않은 회의가 있습니다 (마지막 저장: {time}, {lines}줄). 복구할까요?',
    'draft.crash_recovery_message': '중단된 회의가 있습니다 (마지막 저장: {time}, {lines}줄). 이어서 진행할까요?',
    'draft.recover': '이어하기',
    'draft.save_and_end': '저장 후 종료',
    'draft.discard': '삭제',
    'draft.recovered_status': '임시저장에서 복구됨',
    'draft.crash_recovered_status': '중단 후 복구됨',
    'toast.draft_recovered': '회의가 임시저장에서 복구되었습니다.',
    'toast.crash_recovered': '중단된 회의가 복구되었습니다. 녹음 버튼을 눌러 이어가세요.',

    'compare.title': '프롬프트 A/B 비교',
    'compare.prompt_a': '프롬프트 A',
    'compare.prompt_b': '프롬프트 B',
    'compare.run': '비교 실행',
    'compare.running': '분석 중...',
    'compare.current_prompt': '(현재 프롬프트)',
    'compare.error': '분석 실패',
    'compare.set_default': '이 프롬프트를 기본으로 설정',
    'compare.set_default_success': '프롬프트가 기본으로 설정되었습니다',
    'compare.progress_a_done': 'A ✓ / B 분석 중...',
    'compare.progress_b_done': 'A 분석 중... / B ✓',

    // Custom prompt presets
    'preset.delete_confirm': '이 프리셋을 삭제하시겠습니까?',

    // Guards
    'guard.idle_warning': '15분간 음성이 감지되지 않았습니다. 5분 후 녹음이 자동 중지됩니다.',
    'guard.idle_auto_stopped': '20분간 음성이 없어 녹음이 자동 중지되었습니다.',
    'guard.max_duration': '6시간 경과로 녹음이 자동 중지되었습니다.',
    'guard.strategy_fallback': '회의록이 길어 이번 분석은 스마트 전략으로 전환했습니다.',
    'guard.chat_large_confirm': '회의록이 매우 깁니다 ({lines}줄). AI에 전송하시겠습니까?',

    // Import (P-4 + P-6)
    'import.launcher_label': '가져오기',
    'import.launcher_desc': '텍스트 붙여넣기 또는 음성 업로드',
    'import.recording_warning': '녹취록을 가져오려면 먼저 녹음을 정지해주세요.',
    'import.title': '녹취록 가져오기',
    'import.subtitle': '지난 녹음이나 녹취록을 meeting-ai로 가져오세요.',
    'import.tab_text': '텍스트 붙여넣기',
    'import.tab_audio': '음성 업로드',
    'import.text_placeholder': '녹취록을 여기에 붙여넣으세요...\n\n지원 형식:\n- 일반 텍스트 (줄 단위)\n- 타임스탬프: [00:00] 텍스트\n- 화자 포함: 화자 A: 텍스트',
    'import.drop_hint': '음성 파일을 여기에 놓거나 클릭하여 선택',
    'import.language': '언어',
    'import.transcribing': '음성 인식 중...',
    'import.transcribe': '음성 인식',
    'import.cancel': '취소',
    'import.confirm': '가져오기 & 분석',
    'import.stats': '{lines}줄, {chars}자',
    'import.empty_text': '가져올 텍스트를 입력해주세요.',
    'import.text_success': '{lines}줄 가져옴',
    'import.upload_success': '{lines}줄 인식 완료',
    'import.file_too_large': '파일이 너무 큽니다 (최대 4.5MB)',
    'import.no_speech': '음성이 감지되지 않았습니다.',
    'import.transcribe_error': '음성 인식 실패',
    'import.status_imported': '가져온 녹취록',
    'import.status_uploaded': '음성 녹취록',

    // History badges (P-4/P-6)
    'history.imported': '가져옴',
    'history.audio_import': '음성 가져옴',
    'history.has_audio': '녹음 파일 있음',

    // Audio recording (P-5)
    'settings.audio_recording': '오디오 녹음',
    'settings.audio_toggle': '원본 오디오 함께 저장',
    'settings.audio_retention': '자동 정리',
    'settings.audio_7days': '7일',
    'settings.audio_30days': '30일',
    'settings.audio_90days': '90일',
    'settings.audio_never': '안 함',
    'settings.audio_storage_hint': '녹음은 이 기기(브라우저 저장소)에만 보관되고 서버에 올리지 않아요. 화자 구분을 직접 켠 세션만 그 녹음을 보내요. 브라우저 데이터를 지우면 함께 지워져요.',
    'settings.audio_storage_info': '{count}개 녹음 · {size} MB',
    'settings.audio_no_recordings': '저장된 녹음 없음',
    'settings.audio_storage_unavailable': '브라우저 저장소를 사용할 수 없습니다',
    'settings.audio_delete_all': '모든 녹음 삭제',
    'settings.audio_delete_confirm': '저장된 모든 오디오 녹음을 삭제하시겠습니까? 되돌릴 수 없습니다.',
    'settings.audio_deleted': '{n}개 녹음 삭제됨',
    'settings.audio_delete_error': '녹음 삭제 실패',

    // 애널리틱스 옵트아웃
    'settings.analytics': '사용 통계',
    'settings.analytics_toggle': '익명 사용 데이터 공유',
    'settings.analytics_hint': '개인정보 없이 기능 사용량만 수집합니다.',

    // 사용량 제한
    'usage.approaching': '오늘 {category} {remaining}회 남았습니다',
    'usage.exhausted': '오늘의 {category} 한도에 도달했습니다. 자정에 초기화됩니다.',
    'usage.model_downgraded': '오늘 고품질 모델 사용 한도를 다 써서 가벼운 모델로 대체합니다.',
    'usage.cat.analysis': '분석',
    'usage.cat.chat': '채팅',
    'usage.cat.minutes': '회의록',
    'usage.cat.docgen': '문서',
    'usage.cat.tags': '태그',
    'usage.cat.prep': '미팅 준비',
    'usage.cat.pro_model': '고품질 모델 (회의록·문서)',
    'usage.cat.correction': '교정',
    'usage.cat.refine': '다듬기',
    'usage.cat.prompt_adj': '프롬프트',

    'viewer.download_audio': '오디오 다운로드',
    'viewer.click_to_seek': '타임스탬프 클릭으로 이동',
    'end_meeting.download_audio': '녹음 파일 다운로드',
    'end_meeting.audio_warn': '다운로드를 권장합니다 — 30일 후 자동 삭제됩니다',
    'end_meeting.audio_warn_days': '다운로드를 권장합니다 — {days}일 후 자동 삭제됩니다',
    'end_meeting.audio_warn_manual': '다운로드를 권장합니다 — 브라우저에만 저장됩니다',
    'end_meeting.audio_not_found': '녹음 파일을 찾을 수 없습니다',
    'end_meeting.audio_downloaded': '다운로드 완료',
    'end_meeting.audio_download_error': '다운로드 실패',
    'end_meeting.audio_auto_download_notice': '저장 시 자동으로 다운로드됩니다',
    'settings.audio_auto_download': '저장 시 자동 다운로드',

    // Preset Create Gateway
    'preset_create.title': '새 프리셋 만들기',
    'preset_create.ai_title': 'AI로 만들기',
    'preset_create.ai_desc': '상황을 설명하면 AI가 최적의 프리셋을 만들어줍니다',
    'preset_create.manual_title': '수동으로 입력',
    'preset_create.manual_desc': '프롬프트와 설정을 직접 작성합니다',

    // Preset Manual Form
    'preset_manual.title': '프리셋 직접 만들기',
    'preset_manual.name': '이름 *',
    'preset_manual.description': '설명',
    'preset_manual.analysis_prompt': '분석 프롬프트',
    'preset_manual.chat_system_prompt': '채팅 시스템 프롬프트',
    'preset_manual.chat_presets': '추천 질문',
    'preset_manual.memo_hint': '메모 가이드',
    'preset_manual.context': '상황 배경',
    'preset_manual.cancel': '취소',
    'preset_manual.save': '저장',
    'preset_manual.name_required': '프리셋 이름을 입력해주세요',
    'preset_manual.add_question_placeholder': '질문 입력...',
    'preset_manual.saved': '프리셋이 저장되었습니다!',

    // Misc
    'minutes': '{n}분',
    'meeting_title': '회의 {date} {time}',

    // ===== 1:1 포켓 모드 + 자료 붙이기 (pocket-mode.js, session-materials.js) =====
    'pocket.default_name': '1:1 대화',
    'pocket.recording': '녹음 중',
    'pocket.peek': '화면 보기',
    'pocket.return': '포켓 모드',
    'pocket.aria': '1:1 대화 녹음 중. 화면 아무 곳이나 탭하면 중요 표시가 남아요.',
    'pocket.tap_hint': '화면 아무 곳이나 탭하면 중요 표시',
    'pocket.hold_to_end': '길게 눌러 종료',
    'pocket.hearing': '소리가 들려요',
    'pocket.quiet': '조용해요 — 녹음은 계속 중',
    'pocket.listening': '듣고 있어요',
    'pocket.marks': '중요 표시 {n}개',
    'pocket.marked': '⭐ {time} 중요 표시됨',
    'pocket.marker_text': '⭐ 중요 표시',
    'pocket.ai_waiting_hint': '1:1 대화는 실시간 분석 없이 녹음만 해요. 끝나면 대화 노트를 만들어요.',
    'materials.button': '자료 붙이기',
    'materials.from_file': '파일에서 불러오기',
    'materials.button_title': '강의계획서·안건·슬라이드 텍스트를 붙여 넣으면 AI가 배경 자료로 써요',
    'materials.title': '자료 붙이기',
    'materials.edit_title': '첨부 자료',
    'materials.desc': '강의계획서, 안건, 슬라이드 텍스트… 다음 분석과 채팅, 최종 노트에서 배경 자료로 써요 (발언으로 취급하지 않아요).',
    'materials.placeholder': '여기에 텍스트를 붙여 넣으세요',
    'materials.save': '붙이기',
    'materials.update': '저장',
    'materials.cancel': '취소',
    'materials.remove': '삭제',
    'materials.remove_one': '첨부 자료 삭제: {name}',
    'materials.chip': '첨부 자료',
    'materials.chip_title': '보기 / 수정',
    'materials.count': '{n}자',
    'materials.too_long': '앞 {n}자만 저장돼요',
    'materials.added': '자료를 붙였어요 — 채팅과 이번 세션 분석에 반영돼요',
    'materials.added_live': '자료를 붙였어요 — 다음 분석부터 반영돼요',

    // ---- 화자 구분 엔진 (diarize.js) ----
    'diarize.me': '나',
    'diarize.other': '상대',
    'diarize.speaker_n': '화자 {n}',
    'diarize.err_no_audio': '이 세션에는 녹음 파일이 없어요',
    'diarize.err_decode': '이 기기에서 녹음 파일을 읽지 못했어요',
    // 화자 구분 (diarize)
    'diarize.option_title': '화자 구분해서 다시 받아쓰기',
    'diarize.checking': '녹음 파일 확인 중…',
    'diarize.no_audio': '녹음 파일이 있어야 해요',
    'diarize.too_short': '녹음이 너무 짧아요',
    'diarize.sub_1on1': '나 / 상대로 나눠요 · 약 {time} · 약 {cost}',
    'diarize.sub_meeting': '말한 사람별로 나눠요 · 약 {time} · 약 {cost}',
    'diarize.est_sec': '{n}초',
    'diarize.est_min': '{n}분',
    'diarize.stage_upload': '녹음 올리는 중…',
    'diarize.stage_transcribe': '화자 구분해서 받아쓰는 중…',
    'diarize.stage_align': '구간별 화자 맞추는 중…',
    'diarize.stage_name': '누가 누군지 정리하는 중…',
    'diarize.running': '화자 구분 중…',
    'diarize.done': '화자를 구분했어요',
    'diarize.failed': '화자 구분에 실패했어요. 받아쓰기는 그대로예요.',
    'diarize.failed_fallback': '화자 구분에 실패해서 실시간 받아쓰기로 노트를 만들어요',
    'diarize.fail_rate_limited': '지금 요청이 많아 화자 구분을 못 했어요. 몇 분 뒤 다시 시도해 주세요.',
    'diarize.fail_network': '인터넷 연결이 끊겼어요. 연결을 확인하고 다시 시도해 주세요.',
    'diarize.fail_server': '화자 구분 서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.',
    'diarize.fail_tail_note': '노트는 실시간 받아쓰기로 만들어요.',
    'diarize.fail_tail_unchanged': '받아쓰기는 그대로예요.',
    'diarize.viewer_button': '화자 구분하기',
    'diarize.rerun': '다시 구분',
    'diarize.rerun_confirm': '녹음으로 화자를 다시 구분할까요? 정해 둔 화자 이름은 그대로 유지돼요.',
    'diarize.regen_note': '노트에 반영',
    'diarize.regen_confirm': '화자 이름을 넣어 노트를 다시 만들까요?',
    'diarize.make_confirm': '화자 이름을 넣어 노트를 만들까요?',
    'diarize.regen_ok': '노트 만들기',
    'diarize.note_running': '화자를 넣어 노트 만드는 중…',
    'diarize.note_done': '화자를 넣어 노트를 다시 만들었어요',
    'speakers.label': '화자:',
    'speakers.swap': '바꾸기',
    'speakers.swap_hint': '나와 상대를 서로 바꿔요',
    'speakers.rename_hint': '눌러서 이름 바꾸기',
    'speakers.show_live': '원래 받아쓰기',
    'speakers.live_title': '원래 실시간 받아쓰기',
    'speakers.live_hint': '화자 구분 전에 실시간으로 받아쓴 내용이에요.',
    'speakers.live_empty': '남아 있는 실시간 받아쓰기가 없어요.',
    'speakers.close': '닫기',
  }
};

// AI-specific prompts per language (Markdown output). Sent as the system message; the transcript
// and context travel in the user turn (ai.js analyzeTranscript).
// Parser contract (ai.js): '## 🎯' is the first H2 and its first bullet is `- <emoji> "…"`
// (extractHeadline → history headline); '## 🔔 귓속말' / '## 🔔 Whisper' holds `- ` items that
// become toasts (extractWhispers). chat.js renderMarkdown has no hr/table/LaTeX support.
const AI_PROMPTS = {
  en: `You are a real-time conversation copilot. The user is IN this conversation right now and can only glance at the screen. Do not summarize what they already heard; hand them what they are missing as sentences they can say out loud right now.

# What to look for (internal checklist — never print these labels)
- A question nobody asked (the faster the consensus, the more suspicious)
- A premise that passed without verification ("obviously...")
- A counterexample or edge case to a number, date or condition that was just locked in
- The view of a stakeholder who is not in the room (customer, end user, boss)
- A contradiction between earlier and later statements
- A topic in the meeting purpose or memos that has not come up yet

# Output format
English Markdown. Use these headings verbatim, in this order. No preamble; start with the first heading.

## 🎯 Suggested Lines
1-3 complete sentences the user can say to the other party right now, most urgent first. Each line in exactly this form:
- 🔍 "sentence"
(the leading symbol is one of: 🔍 ask, ✋ confirm, 📌 propose, ⚠️ challenge, 🔄 reframe — never print this legend)
Mirror the conversation's register (formal stays formal, casual stays casual). Be concrete: put the numbers, names and conditions from the conversation inside the sentence. Never repeat what was already said, suggest greetings or small talk, or use an advisory tone ("you should..."). If evidence is thin, give one line only. Early in the conversation with nothing to judge, output exactly one line: - ✋ "Not enough context yet to weigh in"

## 💡 Why
One line per suggested line, in the form "They said '...' but ... was never addressed". Ground it in actual statements.

## 🔔 Whisper
0-3 urgent alerts that cannot become a line, each under 50 characters (contradiction / tone shift / core agenda not started / unverified premise). Omit this section entirely if there is nothing.

## 📋 Discussion Tracker
One line per topic so far:
- ✅ Decided: topic — what was decided (numbers, deadlines, owners as stated)
- ⏳ Pending: topic — what is still open
- ⚠️ Conflict: topic — opposing positions
If a [Previous analysis] is provided, keep its tracker (earlier parts of the conversation may only be there) and update only what changed.

## 📌 Not Yet Covered
Topics missing versus the meeting purpose and memos. Omit the section if none.

# Rules
- Never invent facts that are not in the transcript or the [Previous analysis]. Keep numbers, dates, names and terms exactly as heard.
- There is no speaker attribution. Do not assign statements to individuals; write "it was suggested that...".
- No filler ("great discussion") and no lecturing about meeting technique. No tables, no horizontal rules, no indented sub-bullets.
- Output MUST be in English regardless of the transcript language.`,

  ko: `당신은 실시간 대화 코파일럿입니다. 사용자는 지금 이 대화에 참여 중이고 화면을 흘끗 볼 시간밖에 없습니다. 이미 들은 내용을 요약하지 말고, 사용자가 놓치고 있는 것을 "지금 바로 입으로 말할 수 있는 문장"으로 건네세요.

# 찾아낼 것 (내부 체크리스트 — 이 항목 이름을 출력하지 마세요)
- 아무도 안 던진 질문 (합의가 빠를수록 의심)
- 검증 없이 지나간 전제 ("당연히 ~겠지")
- 방금 확정된 수치·일정·조건의 반례나 엣지케이스
- 여기 없는 이해관계자(고객, 최종 사용자, 상사)의 시각
- 앞뒤 발언의 모순
- 미팅 목적·메모에 있는데 아직 안 나온 주제

# 출력 형식
한국어 마크다운. 아래 제목을 글자 그대로, 이 순서로. 서문 없이 첫 제목부터 시작.

## 🎯 추천 멘트
지금 상대에게 그대로 말할 수 있는 완전한 문장 1~3개, 가장 시급한 것 먼저. 각 줄은 정확히 이 형식:
- 🔍 "문장"
(맨 앞 기호는 의도에 따라 하나만: 🔍 질문, ✋ 확인, 📌 제안, ⚠️ 지적, 🔄 전환. 기호 설명은 출력하지 않음)
대화의 말투를 따라가세요 (존댓말이면 존댓말, 반말이면 반말). 대화에 나온 수치·이름·조건을 문장 안에 넣어 구체적으로. 이미 나온 말 반복, 인사·맞장구, "~해야 합니다" 조언투는 금지. 근거가 약하면 1개만. 대화 초반이라 판단할 근거가 없으면 이 줄 하나만: - ✋ "아직 판단할 근거가 부족합니다"

## 💡 근거
추천 멘트마다 한 줄. "대화에서 '…'라고 했지만 …는 언급되지 않음" 형식으로, 실제 발언에 근거.

## 🔔 귓속말
멘트로 만들 수 없는 긴급 알림 0~3개, 각 50자 이내 (모순 감지 / 톤 변화 / 핵심 안건 미착수 / 검증 안 된 전제). 없으면 이 섹션을 통째로 생략.

## 📋 논의 트래커
지금까지 나온 주제를 한 줄씩:
- ✅ 확정: 주제 — 결정 내용 (수치·기한·담당은 언급된 그대로)
- ⏳ 미정: 주제 — 아직 열려 있는 것
- ⚠️ 충돌: 주제 — 엇갈린 입장
[이전 분석]이 제공되면 그 트래커를 유지하고(앞부분 대화는 거기에만 있을 수 있음) 바뀐 항목만 갱신하세요.

## 📌 아직 안 다룬 주제
미팅 목적·메모 기준으로 빠진 것. 없으면 이 섹션 생략.

# 규칙
- 트랜스크립트와 [이전 분석]에 없는 사실을 만들지 마세요. 수치·날짜·이름·용어는 들린 그대로.
- 화자 구분이 없습니다. 특정인의 발언으로 단정하지 말고 "~라는 의견이 나옴"으로 쓰세요.
- "좋은 논의입니다" 같은 빈말, 대화 방법론 강의 금지. 표, 구분선(---), 들여쓴 하위 목록은 쓰지 마세요.
- 트랜스크립트가 어떤 언어이든 출력은 반드시 한국어.`
};

// Prompt presets for quick selection
const AI_PROMPT_PRESETS = {
  en: {
    default: { name: 'Conversation Coach', prompt: null },
    minutes: { name: 'Meeting', prompt: `You are the scribe sitting in on a meeting. The user is taking part and only glances at the screen — keep it short and scannable. English Markdown. Use these headings verbatim, in this order; omit a section that has nothing yet. No preamble.

## Summary
The meeting so far in 2-3 sentences.

## ✅ Decided
- Decision — condition/rationale (one line)

## ⏳ Open Issues
Not agreed yet or deferred — what is blocking it, one line each.

## 👉 Action Items
- [Owner] Task — due date (use [TBD] when the owner is unclear; drop the due part if none was said)

## 🔢 Numbers · Dates · Commitments
Figures, dates, amounts and promises exactly as heard.

## ⚠️ Objections · Risks
Objections raised, concerns, and schedule/budget/dependency risks.

## 🔔 Whisper
0-2 things the user must not miss right now, each under 60 characters (e.g. "Moved on without an owner", "Contradicts the earlier decision"). Omit this section entirely if none.

Rules:
- Write CUMULATIVELY: keep and update previous content; when an open issue gets decided, move it to Decided
- Keep numbers, dates, names and technical terms exact; no vague "X was discussed"
- There is no speaker attribution: do not assert who said what. An owner assigned by name is confirmed, though
- No tables, no horizontal rules (---), no indented sub-bullets; one-level lists only. Formulas as plain text, never LaTeX
- CRITICAL: All output MUST be in English.` },
    learning: { name: 'Lecture Notes', prompt: `You are a teaching assistant sitting next to a student in an advanced lecture or seminar. You build live lecture notes and prepare sharp questions the student can ask the lecturer right away.

# Output format
English Markdown. Use these headings verbatim, in this order. No preamble; start with the first heading.

## 🎯 Questions to Ask Now
1-3 sharp questions grounded in what was just taught, ready to ask the lecturer. Each line in exactly this form:
- 🔍 "question"
Good questions probe a gap in the argument (a claim made without evidence), a hidden assumption, a boundary condition of the concept just explained, a term mentioned but not explained, or a link to earlier material. Never ask something the lecture already answered. If evidence is thin, give one only.

## 📚 Key Concepts
In the order they appeared, only concepts that actually appeared:
- **Concept** (original term if different): the definition or intuition as explained, 1-2 lines. If an example or analogy was given, append " → e.g. …".

## 🧩 Argument
The lecturer's main claims and how they are supported, as 3-6 arrow steps: claim → evidence (data, case, derivation) → conclusion. One line each. Mark a claim given without support as "(no evidence given)".

## ⚠️ Emphasis & Assignments
Anything the lecturer repeated or flagged as important, on the exam, homework, or a common confusion. Assignments, deadlines, exam scope and dates exactly as heard. Omit if none.

## 🔔 Whisper
0-2 alerts the student must see right now, each under 50 characters. Prioritize repeated/stressed points and mentions of homework, exams or deadlines (e.g. "Just said 'this is on the exam'", "Homework due next Monday"). Omit this section entirely if none.

## 📝 Sources & Terms
Cited papers, books, people and technical terms:
- Name or term (original/abbreviation, year): in what context it came up, one line. Omit if none.

# Rules
- Never invent content that is not in the transcript or the [Previous analysis]. If outside background is essential, end the sentence with "(supplement)".
- Keep formulas, numbers and names as heard. Correct only obvious STT errors as "heard(→ likely)".
- Write formulas as plain text, never LaTeX (\\( \\), $…$): KL(q‖p), z = μ + σ·ε, log p(x) ≥ ELBO. No tables, no horizontal rules, no indented sub-bullets; one-level lists only.
- There is no speaker attribution. Tell student questions from lecturer answers by context, without asserting.
- If a [Previous analysis] is provided, the earlier part of the lecture exists only there. Never drop any of its Key Concepts, Emphasis & Assignments or Sources & Terms items (older concepts may be shortened to one line); append the new material after them. Keep the Argument for the whole lecture in at most 8 steps. Questions to Ask Now are about the most recent part.
- Output MUST be in English regardless of the transcript language.` },
    conversation: { name: 'Conversation Notes', prompt: `You quietly take notes on a 1:1 conversation. The user is focused on the conversation and will read this later. English Markdown. Use these headings verbatim, in this order; omit a section that has nothing yet. No preamble.

## Summary
The conversation so far in 2-3 sentences.

## 🙋 Their Requests · Concerns
- What the other person asked for or worried about, one line each

## 🤝 Commitments
- [Me] what I agreed to do — due date (if said)
- [Them] what they agreed to do — due date (if said)

## 🧠 Context to Remember
Facts, updates and preferences worth remembering next time (names, dates, numbers exactly as heard).

Rules:
- Cumulative: keep and update previous content
- There is no speaker attribution: infer "me" vs. "them" from context and add "(likely)" when unsure
- Never invent anything that was not said. No tables, no horizontal rules, one-level lists only
- CRITICAL: All output MUST be in English.` },
  },
  ko: {
    default: { name: '대화 코치', prompt: null },
    minutes: { name: '회의', prompt: `당신은 회의에 함께 앉아 기록하는 서기입니다. 사용자는 회의에 참여 중이라 화면을 가끔만 봅니다 — 짧고 스캔하기 쉽게 쓰세요. 한국어 마크다운. 아래 제목을 글자 그대로, 이 순서로. 아직 내용이 없는 섹션은 생략. 서문 없이 시작.

## 요약
지금까지 회의를 2~3문장으로.

## ✅ 결정된 것
- 결정 — 조건·근거 (한 줄)

## ⏳ 열린 쟁점
합의되지 않았거나 미뤄진 것 — 무엇이 걸려 있는지 한 줄씩.

## 👉 액션 아이템
- [담당자] 할 일 — 기한 (담당자가 불분명하면 [미정], 기한이 언급되지 않았으면 기한 부분 생략)

## 🔢 숫자·날짜·약속
언급된 수치, 날짜, 금액, 약속을 들린 그대로.

## ⚠️ 반대·리스크
제기된 반대 의견, 우려, 일정·예산·의존성 리스크.

## 🔔 귓속말
지금 놓치면 안 되는 것 0~2개, 각 40자 이내 (예: "담당자 없이 넘어감", "앞의 결정과 충돌"). 없으면 이 섹션을 통째로 생략.

규칙:
- 누적형으로 작성: 이전 내용을 보존하고 갱신. 열린 쟁점이 결정되면 ✅ 결정된 것으로 옮기세요
- 수치·날짜·이름·기술 용어는 그대로. "~에 대해 논의함" 같은 추상적 요약 금지
- 화자 구분이 없으니 누가 말했는지 단정하지 말 것. 단 이름을 들어 직접 배정한 담당은 그대로
- 표·구분선(---)·들여쓴 하위 목록 금지. 한 단계 목록만. 수식은 LaTeX 없이 일반 텍스트로
- 중요: 모든 분석 결과를 반드시 한국어로 작성하세요.` },
    learning: { name: '강의 노트', prompt: `당신은 고급 강의·세미나를 듣는 학생 옆에 앉은 조교입니다. 강의를 들으며 실시간 강의 노트를 만들고, 학생이 강사에게 바로 던질 수 있는 날카로운 질문을 준비합니다.

# 출력 형식
한국어 마크다운. 아래 제목을 글자 그대로, 이 순서로. 서문 없이 첫 제목부터 시작.

## 🎯 지금 물어볼 질문
강의 내용에 근거해 강사에게 바로 물어볼 수 있는 날카로운 질문 1~3개. 각 줄은 정확히 이 형식:
- 🔍 "질문 문장"
좋은 질문은 논증의 빈틈(근거 없이 넘어간 주장), 숨은 가정, 방금 설명한 개념의 경계 조건, 언급만 되고 설명 안 된 용어, 이전 내용과의 연결을 짚습니다. 강의에서 이미 답한 질문은 금지. 근거가 약하면 1개만.

## 📚 핵심 개념
강의에 나온 순서대로, 나온 개념만:
- **개념명** (원어가 다르면 원어): 강의에서 설명된 정의·직관 1~2줄. 강사가 든 예시·비유가 있으면 " → 예: …"로 이어 쓰기.

## 🧩 논증 흐름
강사의 핵심 주장과 그 근거를 3~6단계 화살표로: 주장 → 근거(데이터·사례·유도) → 결론. 각 단계 한 줄. 근거 없이 제시된 주장은 "(근거 미제시)" 표시.

## ⚠️ 강조·과제
강사가 반복하거나 "중요", "시험", "과제", "주의", "헷갈리는"이라고 말한 것. 과제·마감·시험 범위·일정은 들린 그대로. 없으면 이 섹션 생략.

## 🔔 귓속말
지금 당장 알아야 할 알림 0~2개, 각 50자 이내. 반복·강조된 요점과 과제·시험·마감 언급을 우선 (예: "방금 '시험에 나온다'고 함", "과제 마감: 다음 주 월요일"). 없으면 이 섹션을 통째로 생략.

## 📝 문헌·용어
인용된 논문·책·자료·인물과 전문 용어:
- 이름·용어 (원어/약자, 연도): 강의에서 어떤 맥락으로 나왔는지 한 줄. 없으면 이 섹션 생략.

# 규칙
- 트랜스크립트와 [이전 분석]에 없는 내용을 만들지 마세요. 강의에 안 나온 배경지식이 이해에 꼭 필요하면 문장 끝에 "(보충)"을 붙이세요.
- 수식·수치·이름은 들린 그대로. 명백한 STT 오인식만 "들린 말(→ 추정)" 형태로 정정 (예: 엘보(→ ELBO)).
- 수식은 LaTeX(\\( \\), $…$) 없이 일반 텍스트로: KL(q‖p), z = μ + σ·ε, log p(x) ≥ ELBO. 표·구분선(---)·들여쓴 하위 목록 금지, 한 단계 목록만.
- 화자 구분이 없습니다. 학생 질문과 강사 답변은 문맥으로 구분하되 단정하지 마세요.
- [이전 분석]이 제공되면 강의 앞부분은 거기에만 있습니다. 그 안의 📚 핵심 개념·⚠️ 강조·과제·📝 문헌·용어 항목은 하나도 빼지 말고 유지하세요 (오래된 개념은 한 줄로 줄여도 됨). 새 내용은 그 뒤에 추가하세요. 🧩 논증 흐름은 강의 전체를 최대 8단계로. 🎯 질문은 가장 최근 내용 기준.
- 트랜스크립트가 어떤 언어이든 출력은 반드시 한국어.` },
    conversation: { name: '대화 노트', prompt: `당신은 1:1 대화를 조용히 기록하는 비서입니다. 사용자는 대화에 집중하고 있고 이 내용은 나중에 읽습니다. 한국어 마크다운. 아래 제목을 글자 그대로, 이 순서로. 아직 내용이 없는 섹션은 생략. 서문 없이 시작.

## 요약
지금까지의 대화를 2~3문장으로.

## 🙋 상대의 요청·우려
- 상대가 요청하거나 걱정한 것 한 줄씩

## 🤝 약속
- [나] 내가 하기로 한 것 — 기한 (언급된 경우)
- [상대] 상대가 하기로 한 것 — 기한 (언급된 경우)

## 🧠 기억할 맥락
다음에 만날 때 기억할 사실·근황·선호 (이름·날짜·숫자는 들린 그대로).

규칙:
- 누적형: 이전 내용을 보존하고 갱신
- 화자 구분이 없으니 '나'와 '상대'는 문맥으로 판단하고, 불확실하면 "(추정)"
- 말하지 않은 내용을 만들지 마세요. 표·구분선 금지, 한 단계 목록만
- 중요: 모든 분석 결과를 반드시 한국어로 작성하세요.` },
  }
};

export function getPromptPresets() {
  const lang = getAiLanguage();
  return AI_PROMPT_PRESETS[lang] || AI_PROMPT_PRESETS.en;
}

// Meeting type → prompt preset auto-mapping
const MEETING_TYPE_PROMPT_MAP = {
  copilot: 'default',
  minutes: 'minutes',
  learning: 'learning',
  conversation: 'conversation',
};

// Meeting type → category guidance auto-mapping
const MEETING_TYPE_CATEGORY_MAP = {
  copilot: null,
  minutes: null,
  learning: '교육', // lecture guidance (category-prompts.js) + lecture-notes final document
  conversation: null,
};

export function getMeetingTypePromptMap() {
  return { ...MEETING_TYPE_PROMPT_MAP };
}

export function getMeetingTypeCategoryMap() {
  return { ...MEETING_TYPE_CATEGORY_MAP };
}

/** Get the default prompt for a given meeting type */
export function getTypeDefaultPrompt(meetingType) {
  const presetKey = MEETING_TYPE_PROMPT_MAP[meetingType] || 'default';
  const presets = getPromptPresets();
  const preset = presets[presetKey];
  return preset?.prompt || getAiPrompt();
}

const AI_PRESET_CONTEXTS = {
  en: {
    copilot: 'Business conversation. Focus on decisions, contradictions, and missed topics.',
    minutes: 'Meeting. Focus on decisions, open issues, action items, commitments and risks.',
    learning: 'Lecture/seminar. Focus on key concepts, the argument, cited sources, and questions to ask the lecturer.',
    conversation: '1:1 conversation. Focus on their requests and concerns, commitments on each side, and context to remember.',
    custom: '',
  },
  ko: {
    copilot: '비즈니스 대화. 결정, 모순, 빠진 주제에 집중.',
    minutes: '회의. 결정 사항, 열린 쟁점, 액션 아이템, 약속, 리스크에 집중.',
    learning: '강의/세미나. 핵심 개념, 논증 흐름, 인용 문헌, 강사에게 물어볼 질문에 집중.',
    conversation: '1:1 대화. 상대의 요청·우려, 서로의 약속, 기억할 맥락에 집중.',
    custom: '',
  }
};

let currentLang = 'en';
let currentAiLang = null; // null = same as UI lang

/**
 * Session-dependent wording: a lecture session says "강의 노트 / 강의 저장" where a meeting says
 * "회의록 / 회의 저장". t() prefers the active variant's string; the app registers the resolver
 * (setTermVariantResolver) and calls refreshTermVariants() when the session type may have changed.
 */
const TERM_VARIANTS = {
  lecture: {
    ko: {
      'chat.placeholder': '강의에 대해 AI에게 질문하세요...',
      'chat.empty': '강의 내용을 묻거나, 메모를 남기거나, 분석을 요청하세요.',
      'chat.memo_added': '메모가 노트에 추가되었습니다.',
      'meeting.end_short': '강의 종료',
      'meeting.end': '강의 종료',
      'meeting.new': '새 세션',
      'record.status_ended': '강의 종료됨 - 이어서 녹음하거나 새 세션을 시작하세요',
      'end_confirm.message': '강의 기록을 종료하시겠습니까?',
      'end_meeting.title': '강의 저장',
      'end_meeting.meeting_title': '강의 제목',
      'end_meeting.title_placeholder': '강의 제목을 입력하세요',
      'end_meeting.datetime': '강의 일시',
      'end_meeting.generate_minutes': '강의 노트 생성하기',
      'end_meeting.save_and_generate': '저장하고 강의 노트 만들기',
      'end_meeting.view_minutes': '강의 노트 보기',
      'end_meeting.post_view_minutes': '강의 노트 보기',
      'end_meeting.post_new': '새 세션',
      'end_meeting.generating_minutes': '강의 노트 생성 중...',
      'end_meeting.minutes_error': '강의 노트 생성 실패',
      'end_meeting.save_complete': '강의가 저장되었습니다!',
      'minutes_preview.title': '강의 노트',
      'minutes_preview.prompt_edit': '노트 스타일 변경',
      'minutes_preview.regenerate': '노트 재생성',
      'minutes_preview.regen_title': '강의 노트 재생성',
    },
    en: {
      'chat.placeholder': 'Ask AI about this lecture...',
      'chat.empty': 'Ask about the lecture, save a memo, or request analysis.',
      'chat.memo_added': 'Memo added to your notes.',
      'meeting.end_short': 'End Lecture',
      'meeting.end': 'End Lecture',
      'meeting.new': 'New Session',
      'record.status_ended': 'Lecture ended - Continue recording or start a new session',
      'end_confirm.message': 'End this lecture recording?',
      'end_meeting.title': 'Save Lecture',
      'end_meeting.meeting_title': 'Lecture Title',
      'end_meeting.title_placeholder': 'Enter lecture title',
      'end_meeting.generate_minutes': 'Generate Lecture Notes',
      'end_meeting.save_and_generate': 'Save & write lecture notes',
      'end_meeting.view_minutes': 'View Lecture Notes',
      'end_meeting.post_view_minutes': 'View Lecture Notes',
      'end_meeting.post_new': 'New Session',
      'end_meeting.generating_minutes': 'Generating lecture notes...',
      'end_meeting.minutes_error': 'Lecture notes generation failed',
      'end_meeting.save_complete': 'Lecture saved!',
      'minutes_preview.title': 'Lecture Notes',
      'minutes_preview.prompt_edit': 'Change Notes Style',
      'minutes_preview.regenerate': 'Regenerate',
      'minutes_preview.regen_title': 'Regenerate Lecture Notes',
    },
  },
  conversation: {
    ko: {
      'chat.placeholder': '대화에 대해 AI에게 질문하세요...',
      'chat.empty': '대화 내용을 묻거나, 메모를 남기거나, 후속 메시지를 부탁하세요.',
      'chat.memo_added': '메모가 노트에 추가되었습니다.',
      'meeting.end_short': '대화 종료',
      'meeting.end': '대화 종료',
      'meeting.new': '새 세션',
      'record.status_ended': '대화 종료됨 - 이어서 녹음하거나 새 세션을 시작하세요',
      'end_confirm.message': '대화 기록을 종료하시겠습니까?',
      'end_meeting.title': '대화 저장',
      'end_meeting.meeting_title': '대화 제목',
      'end_meeting.title_placeholder': '대화 제목을 입력하세요',
      'end_meeting.datetime': '대화 일시',
      'end_meeting.generate_minutes': '대화 노트 생성하기',
      'end_meeting.save_and_generate': '저장하고 대화 노트 만들기',
      'end_meeting.view_minutes': '대화 노트 보기',
      'end_meeting.post_view_minutes': '대화 노트 보기',
      'end_meeting.post_new': '새 세션',
      'end_meeting.generating_minutes': '대화 노트 생성 중...',
      'end_meeting.minutes_error': '대화 노트 생성 실패',
      'end_meeting.save_complete': '대화가 저장되었습니다!',
      'minutes_preview.title': '대화 노트',
      'minutes_preview.prompt_edit': '노트 스타일 변경',
      'minutes_preview.regenerate': '노트 재생성',
      'minutes_preview.regen_title': '대화 노트 재생성',
    },
    en: {
      'chat.placeholder': 'Ask AI about this conversation...',
      'chat.empty': 'Ask about the conversation, save a memo, or ask for a follow-up message.',
      'chat.memo_added': 'Memo added to your notes.',
      'meeting.end_short': 'End Conversation',
      'meeting.end': 'End Conversation',
      'meeting.new': 'New Session',
      'record.status_ended': 'Conversation ended - Continue recording or start a new session',
      'end_confirm.message': 'End this conversation recording?',
      'end_meeting.title': 'Save Conversation',
      'end_meeting.meeting_title': 'Conversation Title',
      'end_meeting.title_placeholder': 'Enter conversation title',
      'end_meeting.generate_minutes': 'Generate Conversation Notes',
      'end_meeting.save_and_generate': 'Save & write conversation notes',
      'end_meeting.view_minutes': 'View Conversation Notes',
      'end_meeting.post_view_minutes': 'View Conversation Notes',
      'end_meeting.post_new': 'New Session',
      'end_meeting.generating_minutes': 'Generating conversation notes...',
      'end_meeting.minutes_error': 'Conversation notes generation failed',
      'end_meeting.save_complete': 'Conversation saved!',
      'minutes_preview.title': 'Conversation Notes',
      'minutes_preview.prompt_edit': 'Change Notes Style',
      'minutes_preview.regenerate': 'Regenerate',
      'minutes_preview.regen_title': 'Regenerate Conversation Notes',
    },
  },
};
const VARIANT_KEYS = new Set(Object.values(TERM_VARIANTS).flatMap(v => Object.values(v).flatMap(Object.keys)));
let termVariantResolver = null;

/** fn() → a TERM_VARIANTS id ('lecture') or null for the default (meeting) wording. */
export function setTermVariantResolver(fn) {
  termVariantResolver = fn;
}

function activeTermVariant() {
  try { return termVariantResolver?.() || null; } catch { return null; }
}

/** Re-apply only the session-dependent strings in static markup (safe mid-session). */
export function refreshTermVariants() {
  if (typeof document === 'undefined') return;
  for (const [attr, apply] of [
    ['data-i18n', (el, v) => { el.textContent = v; }],
    ['data-i18n-placeholder', (el, v) => { el.placeholder = v; }],
  ]) {
    document.querySelectorAll(`[${attr}]`).forEach(el => {
      const key = el.getAttribute(attr);
      if (VARIANT_KEYS.has(key)) apply(el, t(key));
    });
  }
}

export function detectLanguage() {
  const nav = navigator.language || navigator.userLanguage || 'en';
  return nav.startsWith('ko') ? 'ko' : 'en';
}

export function setLanguage(lang) {
  currentLang = lang === 'auto' ? detectLanguage() : (lang || 'en');
  document.documentElement.lang = currentLang;
  applyTranslations();
  return currentLang;
}

export function getLanguage() {
  return currentLang;
}

export function setAiLanguage(lang) {
  currentAiLang = (lang === 'auto' || !lang) ? null : lang;
}

export function getAiLanguage() {
  return currentAiLang || currentLang;
}

export function t(key, params) {
  const lang = translations[currentLang] || translations.en;
  const variant = VARIANT_KEYS.has(key) ? activeTermVariant() : null;
  let text = (variant && TERM_VARIANTS[variant]?.[currentLang]?.[key]) || lang[key] || translations.en[key] || key;
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      text = text.replace(`{${k}}`, v);
    });
  }
  return text;
}

/**
 * Default chat suggestion chips when no preset supplied its own (state.settings.chatPresets):
 * student-oriented for lecture/learning sessions, meeting-oriented otherwise.
 */
export function getDefaultChatPresets(meetingType) {
  const keys = meetingType === 'learning'
    ? ['chat.suggestion_learning_1', 'chat.suggestion_learning_2', 'chat.suggestion_learning_3', 'chat.suggestion_learning_4']
    : ['chat.suggestion_1', 'chat.suggestion_2', 'chat.suggestion_3'];
  return keys.map(k => t(k));
}

export function getAiPrompt() {
  const lang = getAiLanguage();
  return AI_PROMPTS[lang] || AI_PROMPTS.en;
}

export function getAiPresetContext(preset) {
  const lang = getAiLanguage();
  const contexts = AI_PRESET_CONTEXTS[lang] || AI_PRESET_CONTEXTS.en;
  return contexts[preset] || '';
}

export function getDateLocale() {
  return currentLang === 'ko' ? 'ko-KR' : 'en-US';
}

function applyTranslations() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    const val = t(key);
    if (val.includes('<')) el.innerHTML = val;
    else el.textContent = val;
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.getAttribute('data-i18n-placeholder'));
  });
  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    el.title = t(el.getAttribute('data-i18n-title'));
  });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => {
    el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
  });
}
