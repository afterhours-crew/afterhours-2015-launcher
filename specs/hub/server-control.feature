# Status: DRAFT (not approved)

Feature: Starting and stopping this PC's server from the game hub

  A game's hub has Play and, beside it, a button for this PC's own server:
  Start Server when it is stopped, Stop Server while it runs. It does what
  the Server tab's This PC card does (games/nfs16/window/state/host.ts),
  so a player never has to open the game's options to stop or restart it.

  # Evidence [CONSTRUCTED]: owner request 2026-12-11: stopping and starting the server should
  # be easy from the game hub; until now only the game's Server tab could stop it.
  @GUI-HUB-001
  Scenario: A server running without the game can be stopped from the hub
    Given this PC's server is in use
    And it runs without the game
    When the player opens the game's hub
    Then beside Play there is "Stop Server"
    And choosing it stops the server

  # Evidence [CONSTRUCTED]: owner request 2026-12-11.
  @GUI-HUB-002
  Scenario: A stopped server can be started from the hub without the game
    Given this PC's server is in use and stopped
    And the server is installed and the game folder is chosen
    When the player chooses "Start Server" in the hub
    Then the server starts on its own, without the game
    And the button then says "Stop Server"

  # Evidence [CONSTRUCTED]: the This PC card's rules (host.ts): the game and its server stop
  # together, the game first.
  @GUI-HUB-003
  Scenario: Stopping the server while playing closes the game first
    Given this PC's server runs with the game
    When the player chooses "Stop Server" in the hub
    Then the game closes, then the server stops

  # Evidence [CONSTRUCTED]: the This PC card's rules (host.ts).
  @GUI-HUB-004
  Scenario Outline: The button waits, and says why, while the server cannot be started or stopped
    Given <situation>
    When the player opens the game's hub
    Then the server button cannot be chosen
    And the hub says why

    Examples:
      | situation                            |
      | the session is preparing or starting |
      | the server is not installed          |
      | no game folder is chosen             |

  # Evidence [CONSTRUCTED]: a server on another PC is started and stopped on that PC.
  @GUI-HUB-005
  Scenario: No server button while another PC's server is in use
    Given a server on another PC is in use
    When the player opens the game's hub
    Then there is no Start Server or Stop Server button
