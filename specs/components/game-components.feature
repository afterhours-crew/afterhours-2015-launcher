# Status: APPROVED 2026-12-11 475f318fbb8d0632

Feature: A game's components, installed and kept up to date by the launcher

  A game's components (its server, for Need for Speed) are the parts of it
  the launcher downloads, installs and keeps up to date. The launcher owns
  all of that for every game, through what each game declares: the
  components the game list names, how each one's release is packed, and the
  game's own hooks. The API is in docs/GAME-MODULES.md ("The component API").

  # Evidence [CONSTRUCTED]: owner decisions 2026-12-11: the launcher ships no server; each
  # game's components are listed in games/games.json with their releases address and key.
  @GUI-CMP-001
  Scenario: The launcher shows exactly the components the game list names for a game
    Given games/games.json lists the component "server" for the game "nfs16"
    When the player opens Settings, Components
    Then Need for Speed's section lists the component "Server"
    And no component the list does not name for that game is shown for it

  # Evidence [CONSTRUCTED]: owner decision 2026-12-11: a game in the library that is missing a
  # component shows it as missing, with a download, in the hub, Downloads and Settings.
  @GUI-CMP-002
  Scenario Outline: A game in the library with a component missing says so, with Download, in <place>
    Given the game "nfs16" is in the library and its component "server" is not installed
    And a signed release of it is published
    When the player looks at <place>
    Then the component shows as not installed, needed to play
    And Download is offered

    Examples:
      | place                                |
      | the game's hub, above Play           |
      | Downloads                            |
      | Settings, Components                 |

  # Evidence [CONSTRUCTED]: owner decision 2026-12-11: a download started anywhere is the
  # download manager's; every place shows the same progress.
  @GUI-CMP-003
  Scenario: A download started from any place is the same download, shown everywhere
    Given the component "server" of the game "nfs16" has a release to download
    When the player presses Download in Settings, Components
    Then Downloads and the game's hub show that download's progress as well
    And pressing Download anywhere else while it runs starts nothing more

  # Evidence [CONSTRUCTED]: src-tauri/src/components.rs and owner decision 2026-12-11 (signed
  # SHA256SUMS.txt, key 7B0BCAB0C98BA6E3 for the Afterhours server).
  @GUI-CMP-004
  Scenario Outline: Only a release that passes every check is installed
    Given the component's latest release <fault>
    When the player downloads it
    Then it is refused with a message saying why
    And the component in use stays as it was

    Examples:
      | fault                                                                  |
      | has a SHA256SUMS.txt not signed with the key the game list gives       |
      | has an archive whose SHA-256 is not the one its signed sums list       |
      | holds a program whose SHA-256 its build-info.json does not record      |
      | holds a build-info.json naming another release or a dirty source tree  |

  # Evidence [CONSTRUCTED]: owner rule: never an older server under newer saves.
  @GUI-CMP-005
  Scenario: Nothing older than the version in use is offered or downloaded
    Given the component "server" of the game "nfs16" is at v0.5.1
    When its latest release is v0.5.1 or older
    Then no update is offered
    And a download of that release is refused

  # Evidence [CONSTRUCTED]: owner decision 2026-12-11: with nothing installed, the newest
  # signed release is the first.
  @GUI-CMP-006
  Scenario: With nothing installed, the newest signed release is the first one
    Given the component "server" of the game "nfs16" is not installed
    When the latest release of it is v0.5.1, signed with the listed key
    Then v0.5.1 is offered for download

  # Evidence [CONSTRUCTED]: owner rule: never replace the server under a game (2026-12-10).
  @GUI-CMP-007
  Scenario: A component is not replaced while its game says it may not be
    Given a session of the game "nfs16" with a game running uses the component "server"
    When a downloaded release of it is to be installed
    Then the update waits with its download kept, and says why
    And it installs once the game says it may, without downloading again

  # Evidence [CONSTRUCTED]: owner rule: the saves are copied before the server changes.
  @GUI-CMP-008
  Scenario: The game's saves are copied before an installed component is replaced, never for the first one
    Given the component "server" of the game "nfs16" is to be replaced by a newer release
    When the update installs
    Then the game copies its saves aside before the switch
    And installing the first release of a component copies nothing

  # Evidence [CONSTRUCTED]: src-tauri/src/components.rs (activate keeps the previous release).
  @GUI-CMP-009
  Scenario: The release in use before is kept, and comes back when the new one does not start
    Given the component "server" of the game "nfs16" was switched from v0.5.0 to v0.5.1
    When v0.5.1 does not start
    Then v0.5.0 is in use again
    And Settings, Components offers Go Back to the release kept from before while one is kept

  # Evidence [CONSTRUCTED]: v0.5.0's installer shipped the server beside the launcher as
  # Afterhours.exe with afterhours-server\build-info.json (scripts/Test-InstallerMigration.ps1).
  @GUI-CMP-010
  Scenario: A copy an earlier launcher installed is taken over when its release can be told
    Given an earlier launcher left the game's server beside the launcher with a build record of that very program
    When the launcher starts
    Then the copy is in use from the launcher's own folder, recorded as taken over
    And the earlier copy is removed from beside the launcher

  # Evidence [CONSTRUCTED]: as GUI-CMP-010; a copy whose release cannot be told keeps working.
  @GUI-CMP-011
  Scenario: A copy whose release cannot be told is left where it is and still runs
    Given an earlier launcher left a server beside the launcher that is neither recorded nor the pinned release's program
    When the launcher starts
    Then that copy stays where it is and the game still runs it
    And the component shows as not installed, with Download

  # Evidence [CONSTRUCTED]: owner decision 2026-12-11: the game's setup downloads its server.
  @GUI-CMP-012
  Scenario: A game's setup installs its missing components before anything else
    Given the player sets up the game "nfs16" and its component "server" is not installed
    When the setup starts
    Then its first step downloads, checks and installs the component, showing its progress
    And the step passes by itself when every component of the game is installed

  # Evidence [CONSTRUCTED]: docs/GAME-MODULES.md ("Where the launcher keeps things").
  @GUI-CMP-013
  Scenario: Each component has a folder of its own in the launcher's folder
    Given the games "racer" and "kart" each list a component "server"
    When both are installed
    Then each is under games\<game>\server in the launcher's folder
    And neither one's update, check or going back changes the other
