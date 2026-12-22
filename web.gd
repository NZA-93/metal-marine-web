extends Node

# Web-only autoload. Keep the exported scenes in charge of chapter choice,
# deployment, physics, checkpoints and respawns.
var ui = JavaScriptBridge.get_interface("window").marine
var callback = JavaScriptBridge.create_callback(_command)
var backdrop: Sprite2D
var chapter := -1
var health := 3
var checkpoint := ""
var pickup := ""
var down := false

func _ready():
	process_mode = Node.PROCESS_MODE_ALWAYS
	ui.command = callback
	get_tree().scene_changed.connect(_scene_changed)
	# The startup scene is already being installed as autoloads initialize.
	_scene_changed.call_deferred()

func _scene_changed():
	var scene = get_tree().current_scene
	if not scene:
		return
	if scene.name == "ChapterSelect":
		chapter = scene.index
		ui.scene("menu", chapter)
	elif scene.name == "StageDhulgath":
		checkpoint = Game.checkpoint_id
		health = scene.player.hp
		down = false
		pickup = ""
		scene.shots.child_entered_tree.connect(_shot)
		backdrop = Sprite2D.new()
		backdrop.texture = ImageTexture.create_from_image(Image.load_from_file("/dusk.png"))
		backdrop.centered = false
		backdrop.z_index = -7
		backdrop.scale = Vector2(1.3, 1.3)
		backdrop.modulate = Color(0.51, 0.59, 0.64)
		scene.add_child(backdrop)
		ui.scene("game", Game.chapter_index(Game.selected_chapter_id))

func _command(args):
	var scene = get_tree().current_scene
	if not scene:
		return
	match args[0]:
		"pause":
			get_tree().paused = args[1]
			Input.release_pressed_events()
		"menu":
			get_tree().paused = false
			Game.return_to_select()
		"chapter":
			if scene.name == "ChapterSelect":
				scene.index = int(args[1])
				scene._refresh()
		"deploy":
			if scene.name == "ChapterSelect":
				scene._drop()
		"press":
			if not get_tree().paused and scene.name == "StageDhulgath":
				Input.action_press(args[1])
		"release":
			Input.action_release(args[1])

func _input(event):
	if event.is_action_pressed("back") and is_instance_valid(backdrop):
		get_viewport().set_input_as_handled()
		ui.pause()

func _process(_delta):
	var scene = get_tree().current_scene
	if not scene or get_tree().paused:
		return
	if scene.name == "ChapterSelect":
		if chapter != scene.index:
			chapter = scene.index
			ui.select(chapter)
		return
	if not is_instance_valid(backdrop):
		return
	# Scroll the distant skyline slowly across the 640 x 448 viewport.
	var left = scene.cam.get_screen_center_position().x - 320
	backdrop.position.x = round(left * (1.0 - 192.0 / (Game.stage_width_px() - 640)))
	var player = scene.player
	if player.hp < health:
		ui.effect("hit")
	health = player.hp
	if down != player.dead:
		down = player.dead
		ui.effect("down" if down else "respawn")
	if checkpoint != Game.checkpoint_id:
		checkpoint = Game.checkpoint_id
		ui.effect("checkpoint")
	if pickup != player.extra:
		pickup = player.extra
		if pickup:
			ui.effect(pickup)

func _shot(node):
	if not node.get_script():
		return
	var friendly := false
	match node.get_script().resource_path:
		"res://actors/bolter_bolt.gd":
			friendly = true
			ui.effect("fire")
		"res://actors/grenade.gd":
			ui.effect("grenade")
			return
		"res://enemies/devourer_shot.gd", "res://enemies/fleshborer.gd":
			pass
		_:
			return
	# Trail follows the projectile and is freed with it. No collision changes.
	var trail := Line2D.new()
	trail.width = 3
	trail.gradient = Gradient.new()
	trail.gradient.colors = PackedColorArray([
		Color.TRANSPARENT, Color("ffbb38") if friendly else Color("ff4462"), Color.WHITE
	])
	trail.points = PackedVector2Array([Vector2.ZERO, Vector2.ZERO])
	node.add_child.call_deferred(trail)
	_aim_trail.call_deferred(node, trail, friendly)

func _aim_trail(node, trail, friendly):
	if is_instance_valid(node) and node.get("dir") is Vector2:
		trail.set_point_position(0, -node.dir.rotated(-node.rotation) * (23 if friendly else 15))
