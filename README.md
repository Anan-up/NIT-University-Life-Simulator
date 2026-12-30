<p align="center">
  <img width="100%" src="https://repository-images.githubusercontent.com/1500762016/c59885fa-6838-4132-8010-f5698145a282" alt="Four Years at NIT · Anan Island pixel art">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Built%20with-JavaScript-32699a?style=flat-square&amp;labelColor=1e3553" alt="Built with · JavaScript">
  <img src="https://img.shields.io/badge/Games-3-137768?style=flat-square&amp;labelColor=1e3553" alt="Games · 3">
</p>

<p align="center">
  <strong><a href="#user-content-guide">Guide</a> · <a href="https://github.com/Anan-up/NIT-University-Life-Simulator/tree/main/js">Source</a> · <a href="LICENSE">License</a> · <a href="https://github.com/Anan-up#user-content-01-studio">Anan Island</a></strong><br>
  <sub>English · <a href="README_Simplified_Chinese.md">Simplified Chinese</a> · <a href="README_Classical_Chinese.md">Traditional Chinese</a></sub>
</p>

> **Design note** · The semester clock stays still during arcade rounds. Save your game, take a break with Campus Chaos and come back in time for class.

<a name="guide"></a>

# Four Years at NIT · v0.40.0

**Extract the entire archive and double-click [index.html](index.html) to play.** The game runs offline in your browser. There’s nothing to install. To choose your own major, start with [New Student Registration](assign.html).

![The campus map and student dashboard on desktop](docs/v40-campus1440.png)

## Pick a game

| Game | What you’ll do | First move |
| --- | --- | --- |
| [Four Years at NIT](index.html) | Balance classes, campus life, and career plans from your first day to graduation | Follow the paper plane for a tour, or select **Go to Class** |
| [Campus Chaos](chaos.html) | Take on a four-minute physics challenge | Pick a student or a cat, then choose your main skill from three options |
| [Cats vs. Dogs](turf.html) | Fight for seven capture points in three minutes | Pick a cat or a dog, enter a circle, and hold **Mark** |

You can also launch either arcade game from **Phone → System**. Save your campus life game first. Arcade rounds leave the semester clock untouched. Leaving the page ends an unfinished round.

## Your first day

1. **Choose a profile.** The game loads your autosave first when you open the main page. To choose a different school, major, gender, seed, or challenge, go to **Phone → System → New Student Registration** and confirm. Select **Assign Dorm**, then **Enter Campus**.
2. **Check your timetable.** When a class is due, **Go to Class** takes you to the right building and starts the lesson. Walking is free. Other travel options may cost money. On a rainy morning, check the travel estimate before heading to an 8 a.m. class.
3. **Find your way around.** Select a building to start moving, or preview a route using the destination menu below the map. Zoom with the mouse wheel or pinch with two fingers. Select **My Location** to find yourself. On narrow screens, open **More** in the map toolbar for campus boundaries and the reference map.
4. **Plan your free time.** Under **Local Activities**, expand an activity to see its costs. Use the button on the right to start it. Choose a focus for the week, then run your weekly plan. It pauses for important choices. You can stop it at any time, and your focus carries over to the next week.
5. **Take care of yourself.** Head back to the dorm when you’re low on energy. Check your campus card balance before spending. Talk to your roommates, join a club, or browse the collection for your next goal.

### Replay the tour

Select **Beginner’s Guide** at the bottom of the page or **Phone → System → Replay Tutorial**. Use **Back** and **Next** or the left and right arrow keys. Press **Esc** or select **Skip** to exit. Registration and both arcade character selection screens have their own guides.

![The tutorial highlights the campus map](docs/v40-guide1440.png)

## Phone and saves

| Tab | What you can do |
| --- | --- |
| Campus | Open your timetable, campus card, running tracker, collection, or cursor settings |
| Messages | Read notifications and group chats |
| Music | Adjust the volume, mute audio, lock in a track, or let the music follow the scene |
| Saves | Check the autosave time and save or load using three manual slots. The game asks for confirmation before overwriting or loading a save |
| System | Replay the guide, reduce interface motion, toggle expansions, launch an arcade game, register a new student, or restart |

Opening the phone pauses the campus life simulation. The game remembers **Reduce Interface Motion** on this device and also respects your system’s reduced motion preference. Essential visual cues for map travel and real-time play remain visible. [View the phone screen](docs/v40-phone390.png)

## Arcade controls

| Action | Campus Chaos | Cats vs. Dogs |
| --- | --- | --- |
| Move and dash | WASD or arrow keys to move, Space to dash | WASD or arrow keys to move, Space to dash |
| Main action | E to pick up or throw, F to ride a bike | Hold E to mark territory, J to attack and steal food |
| Other actions | 1, 2, or 3 to use a skill | Q to call for backup, F to open faction relations |
| Restart or change character | R to restart, Esc to return to character selection | R to restart, Esc to close the faction panel or return to character selection |

On a touchscreen, steer with the left joystick and tap the action buttons on the right.

In **Campus Chaos**, follow the prompts to dash into a cauldron, run through a food delivery circle, or hold your ground to capture a point. Finish three waves, then follow the green line back to your starting point.

In **Cats vs. Dogs**, the faction holding the most points at the final whistle wins. Chaos breaks a tie.

Choose a daily, random, or custom seed on the character selection screen. After a round, retry the same seed or select **Battle Report / PNG** to export an image.

## Updates and local data

- **Full download.** Extract the archive and open the NIT folder. **Update package.** If you have the v0.39.0 road network release, close the game and extract the update into the folder containing your existing `index.html`. Allow it to overwrite matching files. Keep the HTML, JavaScript, and assets together. For earlier versions, use the full download.
- **Backups.** Back up your original folder and custom maps. Saves, collection progress, music settings, and cursor preferences live in your browser. Copying the game folder won’t copy those records. Keep using the same browser, profile, and file path. Avoid private browsing and clearing site data.
- **Compatibility.** This release keeps the existing save format, time rules, dorm assignments, and map. The new key `nit_orientation_v1` records whether you completed or skipped the main tour. `nit_motion` stores your motion preference. If local storage is unavailable, the tour invitation may return after a refresh.
- **Troubleshooting.** If there’s no sound, click the page once to enable audio, then check mute and volume on the in-game phone. If the layout looks wrong, make sure you extracted the whole archive. Close the old tab and reopen the game.

## Map, release notes, and tests

- [Map calibration](docs/CALIBRATION.md) · [Map test page](map.html) · [Map data](docs/mapData.json). The map retains 30 hand-drawn roads, 85 waypoints, and 81 connected locations. Entrance positions are estimates you can fine-tune. Load older drafts manually.
- v0.40.0 refreshes the student profile, activity panel, phone icons, registration, and arcade screens. It adds four guided tours and animations for stat changes, travel, character selection, and results.
- [Gameplay tests](test.html) · [Data checks](dev.html) · [Development history](docs/HISTORY.md) · [Majors](docs/NIT-MAJORS.md) · [Dorm assignments](docs/NIT-DORMS-2026.md).
- Developers can run `node tests/map-rebuild.cjs` with Node.js from the game’s root directory. Browser tests require Playwright and Chromium. To use a local Edge installation, set `P0_BROWSER` to its executable path. Run `node tests/campus-edition-browser.cjs` to check the guides, touch and keyboard controls, phone, and motion preferences.



---

## License

[MIT](https://opensource.org/license/mit)
