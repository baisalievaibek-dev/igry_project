extends Control

var gold: int = 1250
var selected_page: String = "play"

var content: Control
var gold_label: Label

var panel_style: StyleBoxFlat
var accent_style: StyleBoxFlat
var button_style: StyleBoxFlat
var nav_style: StyleBoxFlat

func _ready() -> void:
	name = "IgryMain"
	_build_styles()
	_build_ui()
	_show_page("play")

func _build_styles() -> void:
	panel_style = StyleBoxFlat.new()
	panel_style.bg_color = Color("#121d2f")
	panel_style.corner_radius_top_left = 20
	panel_style.corner_radius_top_right = 20
	panel_style.corner_radius_bottom_left = 20
	panel_style.corner_radius_bottom_right = 20
	panel_style.border_width_left = 2
	panel_style.border_width_top = 2
	panel_style.border_width_right = 2
	panel_style.border_width_bottom = 2
	panel_style.border_color = Color("#283b5a")

	accent_style = StyleBoxFlat.new()
	accent_style.bg_color = Color("#c99a4a")
	accent_style.corner_radius_top_left = 14
	accent_style.corner_radius_top_right = 14
	accent_style.corner_radius_bottom_left = 14
	accent_style.corner_radius_bottom_right = 14

	button_style = StyleBoxFlat.new()
	button_style.bg_color = Color("#1b2a43")
	button_style.corner_radius_top_left = 12
	button_style.corner_radius_top_right = 12
	button_style.corner_radius_bottom_left = 12
	button_style.corner_radius_bottom_right = 12

	nav_style = StyleBoxFlat.new()
	nav_style.bg_color = Color("#0d1728")
	nav_style.corner_radius_top_left = 18
	nav_style.corner_radius_top_right = 18
	nav_style.corner_radius_bottom_left = 18
	nav_style.corner_radius_bottom_right = 18

func _build_ui() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	var background := ColorRect.new()
	background.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	background.color = Color("#09111f")
	add_child(background)

	var top_bar := PanelContainer.new()
	top_bar.position = Vector2(24, 18)
	top_bar.size = Vector2(1232, 82)
	top_bar.add_theme_stylebox_override("panel", nav_style)
	add_child(top_bar)

	var top_margin := MarginContainer.new()
	top_margin.anchor_right = 1.0
	top_margin.anchor_bottom = 1.0
	top_margin.offset_left = 18
	top_margin.offset_right = -18
	top_margin.offset_top = 10
	top_margin.offset_bottom = -10
	top_bar.add_child(top_margin)

	var top_row := HBoxContainer.new()
	top_row.add_theme_constant_override("separation", 16)
	top_margin.add_child(top_row)

	var brand := Label.new()
	brand.text = "КЫРГЫЗ ЫРЫСЫ"
	brand.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	brand.add_theme_font_size_override("font_size", 25)
	brand.add_theme_color_override("font_color", Color("#f0d59a"))
	top_row.add_child(brand)

	var stats := HBoxContainer.new()
	stats.add_theme_constant_override("separation", 10)
	top_row.add_child(stats)

	var stamina := _create_chip("⚡ 100", Color("#f4b86a"))
	stats.add_child(stamina)

	gold_label = _create_chip("● " + str(gold), Color("#e8c76c"))
	stats.add_child(gold_label)

	var profile_shortcut := Button.new()
	profile_shortcut.text = "♟"
	profile_shortcut.custom_minimum_size = Vector2(48, 48)
	profile_shortcut.add_theme_stylebox_override("normal", button_style)
	profile_shortcut.pressed.connect(func(): _show_page("profile"))
	stats.add_child(profile_shortcut)

	content = Control.new()
	content.position = Vector2(24, 116)
	content.size = Vector2(1232, 510)
	add_child(content)

	var nav := PanelContainer.new()
	nav.position = Vector2(330, 642)
	nav.size = Vector2(620, 62)
	nav.add_theme_stylebox_override("panel", nav_style)
	add_child(nav)

	var nav_row := HBoxContainer.new()
	nav_row.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	nav_row.alignment = BoxContainer.ALIGNMENT_CENTER
	nav_row.add_theme_constant_override("separation", 18)
	for child in nav_row.get_children():
		child.queue_free()
	nav.add_child(nav_row)

	_create_nav_button(nav_row, "Игра", "play")
	_create_nav_button(nav_row, "Магазин", "shop")
	_create_nav_button(nav_row, "Профиль", "profile")

func _create_chip(text: String, color: Color) -> Label:
	var chip := Label.new()
	chip.text = text
	chip.custom_minimum_size = Vector2(110, 44)
	chip.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	chip.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	chip.add_theme_font_size_override("font_size", 18)
	chip.add_theme_color_override("font_color", color)
	chip.add_theme_stylebox_override("normal", button_style)
	return chip

func _create_nav_button(parent: Node, text: String, page: String) -> void:
	var button := Button.new()
	button.text = text
	button.custom_minimum_size = Vector2(170, 46)
	button.add_theme_font_size_override("font_size", 17)
	button.add_theme_stylebox_override("normal", button_style)
	button.pressed.connect(func(): _show_page(page))
	parent.add_child(button)

func _clear_content() -> void:
	for child in content.get_children():
		child.queue_free()

func _show_page(page: String) -> void:
	selected_page = page
	_clear_content()
	match page:
		"shop":
			_build_shop()
		"profile":
			_build_profile()
		"play":
			_build_play()

func _build_play() -> void:
	var card := PanelContainer.new()
	card.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	card.add_theme_stylebox_override("panel", panel_style)
	content.add_child(card)

	var margin := MarginContainer.new()
	margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	margin.add_theme_constant_override("margin_left", 36)
	margin.add_theme_constant_override("margin_right", 36)
	margin.add_theme_constant_override("margin_top", 36)
	margin.add_theme_constant_override("margin_bottom", 36)
	card.add_child(margin)

	var columns := HBoxContainer.new()
	columns.add_theme_constant_override("separation", 36)
	margin.add_child(columns)

	var left := VBoxContainer.new()
	left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	left.add_theme_constant_override("separation", 16)
	columns.add_child(left)

	var mode := Label.new()
	mode.text = "РЕЖИМ ИСПЫТАНИЯ"
	mode.add_theme_font_size_override("font_size", 16)
	mode.add_theme_color_override("font_color", Color("#d6b56f"))
	left.add_child(mode)

	var title := Label.new()
	title.text = "Лук на Тянь-Шане"
	title.add_theme_font_size_override("font_size", 42)
	title.add_theme_color_override("font_color", Color("#fff8e8"))
	left.add_child(title)

	var subtitle := Label.new()
	subtitle.text = "Выберите цель, натяните тетиву и попадите точно в центр."
	subtitle.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	subtitle.add_theme_font_size_override("font_size", 19)
	subtitle.add_theme_color_override("font_color", Color("#bdc8d8"))
	left.add_child(subtitle)

	var spacer := Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	left.add_child(spacer)

	var play_button := Button.new()
	play_button.text = "НАЧАТЬ ИСПЫТАНИЕ"
	play_button.custom_minimum_size = Vector2(260, 64)
	play_button.add_theme_font_size_override("font_size", 20)
	play_button.add_theme_stylebox_override("normal", accent_style)
	play_button.pressed.connect(_start_challenge)
	left.add_child(play_button)

	var right := PanelContainer.new()
	right.custom_minimum_size = Vector2(520, 0)
	right.add_theme_stylebox_override("panel", button_style)
	columns.add_child(right)

	var mountain := Label.new()
	mountain.text = "▲  ▲  ▲\n  /\\  /\\  /\\\n ГОРА КЫРГЫЗСТАНА"
	mountain.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mountain.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	mountain.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	mountain.add_theme_font_size_override("font_size", 34)
	mountain.add_theme_color_override("font_color", Color("#dce6f2"))
	right.add_child(mountain)

func _start_challenge() -> void:
	var dialog := AcceptDialog.new()
	dialog.title = "Испытание готово"
	dialog.dialog_text = "Режим стрельбы запускается в следующей сцене проекта."
	add_child(dialog)
	dialog.popup_centered()

func _build_shop() -> void:
	var title := Label.new()
	title.text = "Магазин"
	title.position = Vector2(8, 0)
	title.add_theme_font_size_override("font_size", 34)
	title.add_theme_color_override("font_color", Color("#fff8e8"))
	content.add_child(title)

	var grid := GridContainer.new()
	grid.position = Vector2(8, 58)
	grid.size = Vector2(1216, 430)
	grid.columns = 3
	grid.add_theme_constant_override("h_separation", 18)
	grid.add_theme_constant_override("v_separation", 18)
	content.add_child(grid)

	_add_shop_card(grid, "Степной лук", "Точный и лёгкий", 350)
	_add_shop_card(grid, "Горный лук", "Для дальних целей", 650)
	_add_shop_card(grid, "Золотая стрела", "Редкая серия", 900)

func _add_shop_card(parent: Node, name: String, description: String, price: int) -> void:
	var card := PanelContainer.new()
	card.custom_minimum_size = Vector2(390, 180)
	card.add_theme_stylebox_override("panel", panel_style)
	parent.add_child(card)

	var margin := MarginContainer.new()
	margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	margin.add_theme_constant_override("margin_left", 20)
	margin.add_theme_constant_override("margin_right", 20)
	margin.add_theme_constant_override("margin_top", 18)
	margin.add_theme_constant_override("margin_bottom", 18)
	card.add_child(margin)

	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 10)
	margin.add_child(column)

	var item_name := Label.new()
	item_name.text = name
	item_name.add_theme_font_size_override("font_size", 24)
	item_name.add_theme_color_override("font_color", Color("#f4dfad"))
	column.add_child(item_name)

	var item_desc := Label.new()
	item_desc.text = description
	item_desc.add_theme_font_size_override("font_size", 16)
	item_desc.add_theme_color_override("font_color", Color("#adb9ca"))
	column.add_child(item_desc)

	var spacer := Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	column.add_child(spacer)

	var buy := Button.new()
	buy.text = "Купить — " + str(price)
	buy.custom_minimum_size = Vector2(0, 46)
	buy.add_theme_stylebox_override("normal", accent_style)
	buy.pressed.connect(func(): _buy_item(name, price, buy))
	column.add_child(buy)

func _buy_item(name: String, price: int, buy: Button) -> void:
	if gold >= price:
		gold -= price
		gold_label.text = "● " + str(gold)
		buy.text = "Куплено"
		buy.disabled = true
	else:
		buy.text = "Недостаточно золота"

func _build_profile() -> void:
	var card := PanelContainer.new()
	card.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	card.add_theme_stylebox_override("panel", panel_style)
	content.add_child(card)

	var margin := MarginContainer.new()
	margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	margin.add_theme_constant_override("margin_left", 36)
	margin.add_theme_constant_override("margin_right", 36)
	margin.add_theme_constant_override("margin_top", 36)
	margin.add_theme_constant_override("margin_bottom", 36)
	card.add_child(margin)

	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 30)
	margin.add_child(row)

	var avatar := Label.new()
	avatar.custom_minimum_size = Vector2(210, 210)
	avatar.text = "◆\nСТРЕЛОК"
	avatar.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	avatar.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	avatar.add_theme_font_size_override("font_size", 26)
	avatar.add_theme_stylebox_override("normal", accent_style)
	row.add_child(avatar)

	var info := VBoxContainer.new()
	info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	info.add_theme_constant_override("separation", 12)
	row.add_child(info)

	var name_label := Label.new()
	name_label.text = "Имя героя"
	name_label.add_theme_font_size_override("font_size", 34)
	name_label.add_theme_color_override("font_color", Color("#fff8e8"))
	info.add_child(name_label)

	var rank := Label.new()
	rank.text = "Уровень 12  •  Лучник Тянь-Шаня"
	rank.add_theme_font_size_override("font_size", 18)
	rank.add_theme_color_override("font_color", Color("#d6b56f"))
	info.add_child(rank)

	var stats_row := HBoxContainer.new()
	stats_row.add_theme_constant_override("separation", 12)
	info.add_child(stats_row)
	stats_row.add_child(_create_stat_card("Попаданий", "87%"))
	stats_row.add_child(_create_stat_card("Рекорд", "48 м"))
	stats_row.add_child(_create_stat_card("Побед", "24"))

func _create_stat_card(title: String, value: String) -> PanelContainer:
	var card := PanelContainer.new()
	card.custom_minimum_size = Vector2(180, 110)
	card.add_theme_stylebox_override("panel", button_style)

	var column := VBoxContainer.new()
	column.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	column.alignment = BoxContainer.ALIGNMENT_CENTER
	card.add_child(column)

	var value_label := Label.new()
	value_label.text = value
	value_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	value_label.add_theme_font_size_override("font_size", 28)
	value_label.add_theme_color_override("font_color", Color("#f0d59a"))
	column.add_child(value_label)

	var title_label := Label.new()
	title_label.text = title
	title_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title_label.add_theme_font_size_override("font_size", 15)
	title_label.add_theme_color_override("font_color", Color("#bdc8d8"))
	column.add_child(title_label)

	return card

func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		get_tree().quit()
