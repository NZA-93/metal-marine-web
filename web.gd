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
var pending_releases := {}
var boss: CharacterBody2D
var boss_max_hp: int
var boss_meter: ColorRect
var stage_width: float

func _ready():
	process_mode = Node.PROCESS_MODE_ALWAYS
	process_physics_priority = 100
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
		ui.scene("menu", chapter, Game.chapters[chapter].one_liner)
	elif scene.name == "StageDhulgath":
		stage_width = Game.stage_width_px()
		checkpoint = Game.checkpoint_id
		health = scene.player.hp
		down = false
		pickup = ""
		# Close-range combat must not put the player behind a larger enemy.
		scene.player.z_index = 2
		for child in scene.get_children():
			if child.get_script() and child.get_script().resource_path == "res://enemies/carnifex.gd":
				_track_boss(child, scene.hud)
		scene.shots.child_entered_tree.connect(_shot)
		backdrop = Sprite2D.new()
		backdrop.texture = ImageTexture.create_from_image(Image.load_from_file("/dusk.png"))
		backdrop.centered = false
		backdrop.z_index = -7
		backdrop.scale = Vector2(1.3, 1.3)
		backdrop.modulate = Color(0.51, 0.59, 0.64)
		scene.add_child(backdrop)
		ui.scene("game", Game.chapter_index(Game.selected_chapter_id))

func _track_boss(enemy, hud):
	boss = enemy
	boss_max_hp = boss.hp
	var bar := ColorRect.new()
	bar.color = Color("11131d")
	bar.position = Vector2(219, 25)
	bar.size = Vector2(202, 9)
	bar.visible = false
	hud.add_child(bar)
	boss_meter = ColorRect.new()
	boss_meter.position = Vector2(2, 2)
	boss_meter.color = Color("fa5646")
	boss_meter.size = Vector2(198, 5)
	bar.add_child(boss_meter)
	boss.tree_exiting.connect(bar.hide)

func _command(args):
	var scene = get_tree().current_scene
	if not scene:
		return
	match args[0]:
		"pause":
			get_tree().paused = args[1]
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
				pending_releases.erase(args[1])
				Input.action_press(args[1])
		"release":
			pending_releases[args[1]] = true

func _physics_process(_delta):
	# A tap may begin and end between ticks. Release after the player has
	# sampled it, even if the pause dialog has since opened.
	for action in pending_releases:
		Input.action_release(action)
	pending_releases.clear()
	var scene = get_tree().current_scene
	if scene and scene.name == "StageDhulgath" and not get_tree().paused:
		# Running past the boss used to let the player walk off the map
		# and fall forever outside the camera, with no way to turn back.
		var player = scene.player
		player.position.x = clampf(player.position.x, 24, stage_width - 24)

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
			ui.select(chapter, Game.chapters[chapter].one_liner)
		return
	if not is_instance_valid(backdrop):
		return
	# Scroll the distant skyline slowly across the 640 x 448 viewport.
	var left = scene.cam.get_screen_center_position().x - 320
	backdrop.position.x = round(left * (1.0 - 192.0 / (stage_width - 640)))
	if is_instance_valid(boss):
		var bar = boss_meter.get_parent()
		bar.visible = not boss.dead and boss.position.x - left < 640
		if bar.visible:
			boss_meter.size.x = round(198.0 * max(0, boss.hp) / boss_max_hp)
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
	_add_trail.call_deferred(node, friendly)

func _add_trail(node, friendly):
	if not is_instance_valid(node) or not node.get("dir") is Vector2:
		return
	var trail := Line2D.new()
	trail.width = 3
	trail.gradient = Gradient.new()
	trail.gradient.set_color(0, Color.TRANSPARENT)
	trail.gradient.add_point(0.7, Color("ffbb38") if friendly else Color("ff4462"))
	trail.add_point(-node.dir.rotated(-node.rotation) * (23 if friendly else 15))
	trail.add_point(Vector2.ZERO)
	node.add_child(trail)
