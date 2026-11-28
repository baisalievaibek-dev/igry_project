extends Node3D

var player: CharacterBody3D
var camera: Camera3D
var score: int = 0
var arrows_left: int = 8
var wind: float = 0.0
var power: float = 0.35
var charging: bool = false
var yaw: float = 0.0
var pitch: float = 0.0
var last_target_distance: float = 35.0
var arrows: Array = []

var hud: Control
var score_label: Label
var arrows_label: Label
var wind_label: Label
var power_bar: ProgressBar
var crosshair: Control
var message_label: Label

func _ready() -> void:
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	_build_world()
	_build_player()
	_build_ui()
	randomize()
	_reset_wind()

func _build_world() -> void:
	var environment := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	var material := ProceduralSkyMaterial.new()
	material.sky_top_color = Color("9bc9ff")
	material.sky_horizon_color = Color("e8d0aa")
	material.ground_bottom_color = Color("61716b")
	material.ground_horizon_color = Color("b9b39a")
	sky.sky_material = material
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.7
	env.fog_enabled = true
	env.fog_light_color = Color("d4c9b5")
	env.fog_density = 0.002
	environment.environment = env
	add_child(environment)

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-42, -35, 0)
	sun.light_energy = 2.0
	sun.shadow_enabled = true
	add_child(sun)

	var ground := StaticBody3D.new()
	var ground_mesh := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = Vector3(160, 1, 160)
	ground_mesh.mesh = box
	var ground_material := StandardMaterial3D.new()
	ground_material.albedo_color = Color("6f8054")
	ground_material.roughness = 0.95
	box.material = ground_material
	var collision := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(160, 1, 160)
	collision.shape = shape
	ground.position.y = -0.5
	ground.add_child(ground_mesh)
	ground.add_child(collision)
	add_child(ground)

	_create_mountains()
	_create_forest()
	_create_yurt(Vector3(-14, 0, -9), 4.2)
	_create_yurt(Vector3(14, 0, -18), 3.4)
	_create_target(Vector3(0, 3.4, -38), 2.7)
	_create_archery_sign(Vector3(-5, 1.8, -10))

func _create_mountains() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 42
	for i in range(28):
		var mountain := MeshInstance3D.new()
		var cone := CylinderMesh.new()
		cone.top_radius = rng.randf_range(2, 7)
		cone.bottom_radius = rng.randf_range(10, 22)
		cone.height = rng.randf_range(18, 38)
		cone.radial_segments = 8
		cone.rings = 2
		mountain.mesh = cone
		var material := StandardMaterial3D.new()
		material.albedo_color = Color(rng.randf_range(.25, .38), rng.randf_range(.29, .42), rng.randf_range(.30, .44))
		material.roughness = 1.0
		cone.material = material
		var angle := i * TAU / 28.0
		var radius := rng.randf_range(58, 78)
		mountain.position = Vector3(cos(angle) * radius, cone.height * .5 - 1.0, sin(angle) * radius - 12)
		mountain.rotation.y = rng.randf_range(0, TAU)
		add_child(mountain)

	for i in range(12):
		var snow := MeshInstance3D.new()
		var cone := CylinderMesh.new()
		cone.top_radius = 0.0
		cone.bottom_radius = 6.0
		cone.height = 9.0
		cone.radial_segments = 8
		snow.mesh = cone
		var material := StandardMaterial3D.new()
		material.albedo_color = Color("edf1ef")
		cone.material = material
		var angle := i * TAU / 12.0
		snow.position = Vector3(cos(angle) * 68, 23, sin(angle) * 68 - 12)
		add_child(snow)

func _create_forest() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 1024
	for i in range(55):
		var tree := Node3D.new()
		var trunk := MeshInstance3D.new()
		var cylinder := CylinderMesh.new()
		cylinder.top_radius = .22
		cylinder.bottom_radius = .35
		cylinder.height = 2.8
		trunk.mesh = cylinder
		trunk.position.y = 1.4
		var trunk_mat := StandardMaterial3D.new()
		trunk_mat.albedo_color = Color("4d3928")
		cylinder.material = trunk_mat
		tree.add_child(trunk)
		for level in range(3):
			var foliage := MeshInstance3D.new()
			var cone := CylinderMesh.new()
			cone.top_radius = .1
			cone.bottom_radius = 1.5 - level * .25
			cone.height = 2.5
			foliage.mesh = cone
			foliage.position.y = 2.5 + level * 1.15
			var foliage_mat := StandardMaterial3D.new()
			foliage_mat.albedo_color = Color("224c3a")
			cone.material = foliage_mat
			tree.add_child(foliage)
		var side := 1 if i % 2 == 0 else -1
		var x := side * rng.randf_range(18, 38)
		var z := rng.randf_range(-48, 8)
		tree.position = Vector3(x, 0, z)
		var scale_factor := rng.randf_range(.65, 1.25)
		tree.scale = Vector3(scale_factor, scale_factor, scale_factor)
		add_child(tree)

func _create_yurt(position: Vector3, radius: float) -> void:
	var yurt := Node3D.new()
	yurt.position = position
	var wall := MeshInstance3D.new()
	var cylinder := CylinderMesh.new()
	cylinder.top_radius = radius * .88
	cylinder.bottom_radius = radius
	cylinder.height = 2.8
	wall.mesh = cylinder
	wall.position.y = 1.4
	var wall_mat := StandardMaterial3D.new()
	wall_mat.albedo_color = Color("ded1ad")
	wall_mat.roughness = 1.0
	cylinder.material = wall_mat
	yurt.add_child(wall)
	var roof := MeshInstance3D.new()
	var cone := CylinderMesh.new()
	cone.top_radius = .15
	cone.bottom_radius = radius * 1.05
	cone.height = 2.3
	roof.mesh = cone
	roof.position.y = 4.0
	var roof_mat := StandardMaterial3D.new()
	roof_mat.albedo_color = Color("9e6b43")
	cone.material = roof_mat
	yurt.add_child(roof)
	var door := MeshInstance3D.new()
	var door_mesh := BoxMesh.new()
	door_mesh.size = Vector3(.9, 1.8, .12)
	door.mesh = door_mesh
	door.position = Vector3(0, .9, radius * .93)
	var door_mat := StandardMaterial3D.new()
	door_mat.albedo_color = Color("3a2b22")
	door_mesh.material = door_mat
	yurt.add_child(door)
	add_child(yurt)

func _create_target(position: Vector3, radius: float) -> void:
	var target := Area3D.new()
	target.name = "Target"
	target.position = position
	var collision := CollisionShape3D.new()
	var shape := CylinderShape3D.new()
	shape.height = .35
	shape.radius = radius
	collision.shape = shape
	collision.rotation.z = PI * .5
	target.add_child(collision)
	target.body_entered.connect(_on_arrow_hit.bind(target))
	add_child(target)

	var rings := [
		{ "r": 2.7, "c": Color("f1e0c2") },
		{ "r": 2.15, "c": Color("9d96dc") },
		{ "r": 1.55, "c": Color("dc5f63") },
		{ "r": 0.95, "c": Color("f2d48a") }
	]
	for ring in rings:
		var disk := MeshInstance3D.new()
		var cylinder := CylinderMesh.new()
		cylinder.top_radius = ring["r"]
		cylinder.bottom_radius = ring["r"]
		cylinder.height = .12
		disk.mesh = cylinder
		disk.rotation.z = PI * .5
		disk.position.z = .16
		var material := StandardMaterial3D.new()
		material.albedo_color = ring["c"]
		material.roughness = .7
		cylinder.material = material
		var ring_holder := Node3D.new()
		ring_holder.position = position
		ring_holder.add_child(disk)
		add_child(ring_holder)

	var stand := MeshInstance3D.new()
	var stand_mesh := CylinderMesh.new()
	stand_mesh.top_radius = .12
	stand_mesh.bottom_radius = .18
	stand_mesh.height = 3.5
	stand.mesh = stand_mesh
	stand.position = position + Vector3(0, -1.75, 0)
	var stand_mat := StandardMaterial3D.new()
	stand_mat.albedo_color = Color("4a3929")
	stand_mesh.material = stand_mat
	add_child(stand)

func _create_archery_sign(position: Vector3) -> void:
	var sign := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = Vector3(5.0, 1.4, .18)
	sign.mesh = box
	sign.position = position
	var material := StandardMaterial3D.new()
	material.albedo_color = Color("6d4c31")
	box.material = material
	add_child(sign)

	var post1 := MeshInstance3D.new()
	var post_mesh := CylinderMesh.new()
	post_mesh.top_radius = .12
	post_mesh.bottom_radius = .12
	post_mesh.height = 2.0
	post1.mesh = post_mesh
	post1.position = position + Vector3(-1.8, -1.7, 0)
	var post_mat := StandardMaterial3D.new()
	post_mat.albedo_color = Color("3d3024")
	post_mesh.material = post_mat
	add_child(post1)
	var post2 := post1.duplicate()
	post2.position = position + Vector3(1.8, -1.7, 0)
	add_child(post2)

func _build_player() -> void:
	player = CharacterBody3D.new()
	player.position = Vector3(0, 1.0, 8)
	var collision := CollisionShape3D.new()
	var shape := CapsuleShape3D.new()
	shape.radius = .35
	shape.height = 1.5
	collision.shape = shape
	collision.position.y = .75
	player.add_child(collision)
	camera = Camera3D.new()
	camera.current = true
	camera.position = Vector3(0, 1.55, 0)
	camera.fov = 72
	player.add_child(camera)
	add_child(player)

func _build_ui() -> void:
	hud = Control.new()
	hud.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(hud)

	score_label = Label.new()
	score_label.text = "УПАЙ: 0"
	score_label.position = Vector2(24, 20)
	score_label.add_theme_font_size_override("font_size", 24)
	hud.add_child(score_label)

	arrows_label = Label.new()
	arrows_label.text = "Жебе: 8"
	arrows_label.position = Vector2(24, 58)
	arrows_label.add_theme_font_size_override("font_size", 20)
	hud.add_child(arrows_label)

	wind_label = Label.new()
	wind_label.position = Vector2(24, 94)
	wind_label.add_theme_font_size_override("font_size", 18)
	hud.add_child(wind_label)

	power_bar = ProgressBar.new()
	power_bar.position = Vector2(24, 660)
	power_bar.size = Vector2(280, 18)
	power_bar.min_value = 0
	power_bar.max_value = 100
	power_bar.value = 35
	hud.add_child(power_bar)

	crosshair = Control.new()
	crosshair.position = Vector2(640, 360)
	crosshair.size = Vector2(30, 30)
	hud.add_child(crosshair)

	var horizontal := ColorRect.new()
	horizontal.position = Vector2(12, 14)
	horizontal.size = Vector2(6, 2)
	horizontal.color = Color("fff4df")
	crosshair.add_child(horizontal)
	var vertical := ColorRect.new()
	vertical.position = Vector2(14, 12)
	vertical.size = Vector2(2, 6)
	vertical.color = Color("fff4df")
	crosshair.add_child(vertical)

	message_label = Label.new()
	message_label.text = "Чычканды басып жебени тарт — коюп атуу"
	message_label.position = Vector2(390, 660)
	message_label.size = Vector2(500, 24)
	message_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	message_label.add_theme_font_size_override("font_size", 16)
	hud.add_child(message_label)

func _reset_wind() -> void:
	wind = randf_range(-3.5, 3.5)
	wind_label.text = "Шамал: %+.1f м/с" % wind

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		yaw -= event.relative.x * .0022
		pitch -= event.relative.y * .0022
		pitch = clamp(pitch, deg_to_rad(-70), deg_to_rad(70))
		player.rotation.y = yaw
		camera.rotation.x = pitch
	if event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_LEFT:
			if event.pressed and arrows_left > 0:
				charging = true
				power = .35
			elif charging:
				charging = false
				_shoot_arrow()
	if event is InputEventKey and event.pressed and event.keycode == KEY_ESCAPE:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED else Input.MOUSE_MODE_CAPTURED

func _process(delta: float) -> void:
	if charging:
		power = min(1.0, power + delta * .42)
		power_bar.value = power * 100
	else:
		power = max(.35, power - delta * .18)
		power_bar.value = power * 100

	var direction := Vector3.ZERO
	if Input.is_key_pressed(KEY_W): direction.z -= 1
	if Input.is_key_pressed(KEY_S): direction.z += 1
	if Input.is_key_pressed(KEY_A): direction.x -= 1
	if Input.is_key_pressed(KEY_D): direction.x += 1
	if direction != Vector3.ZERO:
		direction = direction.normalized()
		direction = direction.rotated(Vector3.UP, yaw)
		var sprint := 1.8 if Input.is_key_pressed(KEY_SHIFT) else 1.0
		player.velocity.x = direction.x * 5.0 * sprint
		player.velocity.z = direction.z * 5.0 * sprint
	else:
		player.velocity.x = move_toward(player.velocity.x, 0, 12 * delta)
		player.velocity.z = move_toward(player.velocity.z, 0, 12 * delta)
	player.velocity.y -= 18 * delta
	player.move_and_slide()
	if player.position.y < 1:
		player.position.y = 1
	player.velocity.y = 0

	if arrows_left == 0:
		message_label.text = "Раунд аяктады  •  R — кайра ойноо"
	if Input.is_key_pressed(KEY_R):
		_restart_round()

func _shoot_arrow() -> void:
	if arrows_left <= 0:
		return
	arrows_left -= 1
	arrows_label.text = "Жебе: %d" % arrows_left

	var arrow := RigidBody3D.new()
	arrow.position = camera.global_position + camera.global_transform.basis.z * -0.8
	arrow.linear_velocity = camera.global_transform.basis.z * -(28 + power * 46)
	arrow.linear_velocity += Vector3(wind * .55, 0, 0)
	arrow.mass = .08
	arrow.contact_monitor = true
	arrow.max_contacts_reported = 4
	arrow.gravity_scale = .75
	var collision := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(.08, .08, 1.2)
	collision.shape = shape
	arrow.add_child(collision)

	var shaft := MeshInstance3D.new()
	var cylinder := CylinderMesh.new()
	cylinder.top_radius = .018
	cylinder.bottom_radius = .018
	cylinder.height = 1.25
	shaft.mesh = cylinder
	shaft.rotation.z = PI * .5
	var shaft_material := StandardMaterial3D.new()
	shaft_material.albedo_color = Color("a98958")
	cylinder.material = shaft_material
	arrow.add_child(shaft)

	var tip := MeshInstance3D.new()
	var cone := CylinderMesh.new()
	cone.top_radius = .12
	cone.bottom_radius = .025
	cone.height = .28
	tip.mesh = cone
	tip.position.z = -.68
	tip.rotation.z = PI * .5
	var tip_material := StandardMaterial3D.new()
	tip_material.albedo_color = Color("dce1e4")
	tip_material.metallic = .7
	cone.material = tip_material
	arrow.add_child(tip)

	arrow.body_entered.connect(_on_arrow_body_entered.bind(arrow))
	add_child(arrow)
	arrows.append(arrow)
	get_tree().create_timer(8).timeout.connect(func():
		if is_instance_valid(arrow): arrow.queue_free()
	)
	_reset_wind()

func _physics_process(delta: float) -> void:
	for arrow in arrows:
		if not is_instance_valid(arrow):
			continue
		arrow.apply_central_force(Vector3(wind * .12, 0, 0))
		if arrow.linear_velocity.length() > .2:
			arrow.look_at(arrow.global_position + arrow.linear_velocity.normalized(), Vector3.UP)

func _on_arrow_body_entered(body: Node3D, arrow: RigidBody3D) -> void:
	if body.name == "Target":
		var impact := arrow.global_position
		var target := body.global_position
		var distance := impact.distance_to(target)
		var points := 0
		if distance < .9: points = 10
		elif distance < 1.7: points = 8
		elif distance < 2.4: points = 5
		elif distance < 3.1: points = 2
		if points > 0:
			score += points
			score_label.text = "УПАЙ: %d" % score
			message_label.text = "+%d упай — сонун сокку!" % points
			arrow.freeze = true
			arrow.linear_velocity = Vector3.ZERO

func _on_arrow_hit(body: Node, target: Area3D) -> void:
	if not body is RigidBody3D:
		return
	var arrow := body as RigidBody3D
	var distance := arrow.global_position.distance_to(target.global_position)
	var points := 0
	if distance < .9:
		points = 10
	elif distance < 1.7:
		points = 8
	elif distance < 2.4:
		points = 5
	elif distance < 3.1:
		points = 2
	if points > 0:
		score += points
		score_label.text = "УПАЙ: %d" % score
		message_label.text = "+%d упай — сонун сокку!" % points
		arrow.freeze = true
		arrow.linear_velocity = Vector3.ZERO

func _restart_round() -> void:
	for arrow in arrows:
		if is_instance_valid(arrow): arrow.queue_free()
	arrows.clear()
	score = 0
	arrows_left = 8
	power = .35
	score_label.text = "УПАЙ: 0"
	arrows_label.text = "Жебе: 8"
	message_label.text = "Чычканды басып жебени тарт — коюп атуу"
	_reset_wind()
