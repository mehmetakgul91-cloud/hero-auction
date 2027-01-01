extends Node3D
## Renders the 3D hero models side by side for review screenshots.
## godot --path mobile/godot res://tools/preview/showcase.tscn -- --out=/tmp/shots

var out := "user://"
var folder := "res://assets/heroes"
var close := false
var models: Array = []


func _ready() -> void:
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--out="):
			out = arg.trim_prefix("--out=")
		elif arg.begins_with("--dir="):
			folder = arg.trim_prefix("--dir=")
		elif arg == "--close":
			close = true
	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color("141a33")
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color("8090c0")
	e.ambient_light_energy = 0.6
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	e.glow_enabled = true
	env.environment = e
	add_child(env)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-50, 30, 0)
	sun.light_energy = 1.3
	sun.shadow_enabled = true
	add_child(sun)
	var rim := DirectionalLight3D.new()
	rim.rotation_degrees = Vector3(-20, 200, 0)
	rim.light_energy = 0.6
	rim.light_color = Color("9fb8ff")
	add_child(rim)
	var floor := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(20, 8)
	floor.mesh = plane
	var fm := StandardMaterial3D.new()
	fm.albedo_color = Color("3a3f52")
	floor.material_override = fm
	add_child(floor)
	var dir := DirAccess.open(folder)
	var files: Array = []
	for f in dir.get_files():
		if f.ends_with(".glb"):
			files.append(f)
	files.sort()
	var spacing := 1.1
	for i in files.size():
		var scene: PackedScene = load(folder + "/" + files[i])
		var hero: Node3D = scene.instantiate()
		hero.position = Vector3((i - (files.size() - 1) / 2.0) * spacing, 0, 0)
		add_child(hero)
		models.append(hero)
	var cam := Camera3D.new()
	cam.position = Vector3(0, 1.6, 4.6)
	cam.rotation_degrees = Vector3(-12, 0, 0)
	cam.fov = 60
	add_child(cam)
	if close:
		await _closeups(cam)
		get_tree().quit()
		return
	await _play_all("Idle", 0.5)
	await _shot("heroes-idle")
	await _play_all("Attack", 0.32)
	await _shot("heroes-attack")
	await _play_all("Hit", 0.12)
	await _shot("heroes-hit")
	cam.position = Vector3(-1.1, 1.4, 2.2)
	cam.rotation_degrees = Vector3(-10, -20, 0)
	await _play_all("Idle", 0.2)
	await _shot("heroes-close")
	get_tree().quit()


func _player(node: Node) -> AnimationPlayer:
	for c in node.find_children("*", "AnimationPlayer", true, false):
		return c
	return null


func _play_all(anim: String, at: float) -> void:
	for m in models:
		var p := _player(m)
		if p == null:
			print("no player in ", m.name)
			continue
		if not p.has_animation(anim):
			print(m.name, " missing ", anim, " has ", p.get_animation_list())
			continue
		p.play(anim)
		p.seek(at * p.get_animation(anim).length, true)
		p.pause()
	await get_tree().process_frame


func _shot(tag: String) -> void:
	for i in 3:
		await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(out.path_join(tag + ".png"))
	print("[shot] ", tag)


func _closeups(cam: Camera3D) -> void:
	var hero: Node3D = models[0]
	hero.position = Vector3.ZERO
	await _play_all("Idle", 0.3)
	cam.fov = 35
	cam.position = Vector3(0.0, 1.05, 4.2)
	cam.look_at(Vector3(0, 0.95, 0))
	await _shot("close-full")
	cam.position = Vector3(0.0, 1.72, 0.85)
	cam.look_at(Vector3(0, 1.68, 0))
	await _shot("close-face")
	cam.position = Vector3(2.6, 1.3, 2.6)
	cam.look_at(Vector3(0, 1.0, 0))
	await _shot("close-side")
	await _play_all("Attack", 0.4)
	cam.position = Vector3(0.0, 1.2, 4.6)
	cam.look_at(Vector3(0, 1.0, 0))
	await _shot("close-attack")
