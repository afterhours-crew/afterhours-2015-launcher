# Status: DRAFT (not approved)

Feature: Browse saved prologue objectives in Need for Speed

  The server's Story report supplies the checkpoints, their order and the
  saved position. The hub and timeline describe the prologue covered by that
  report. The highlight is the row the player is reading.

  # Evidence [CONSTRUCTED]: games/nfs16/window/Hub.svelte and state/story.ts use the
  # story report's objectives as the denominator, excluding the after-intro marker.
  @GUI-STY-001
  Scenario: The hub summarises the prologue and names the next objective
    Given the server reports three completed objectives out of five and a terminal marker
    When the player opens the game's hub
    Then the Story card shows Prologue at 60 percent and names the saved objective as next
    And after all five objectives are complete it shows 100 percent with no next objective

  # Evidence [CONSTRUCTED, OBSERVED]: Owner request and 0.6.2 browser fixture, 2026-12-12.
  # Down and Select left the marker on Diner Dash; Back restored the Story card highlight.
  @GUI-STY-002
  Scenario: Browse the timeline without changing the saved position
    Given the report places the driver at the second of several checkpoints
    When the player enters Story from the hub card
    Then the list shows every reported checkpoint in story order and opens on the second one
    And the saved checkpoint says You are here, other completed rows say Completed and the rest say Upcoming
    When the player moves the highlight to an upcoming row and presses Select
    Then the marker stays on the saved checkpoint, no preview opens and the save is unchanged
    When the player goes Back
    Then focus returns to the hub's Story card

  # Evidence [CONSTRUCTED]: state/story.ts and views/profile/Story.svelte keep the
  # saved position visible even when the terminal checkpoint is also marked complete.
  @GUI-STY-003
  Scenario: A completed prologue still shows where the save is
    Given all five objectives are complete and the reported saved checkpoint is after the intro
    When the player opens Story
    Then the prologue shows 100 percent
    And the terminal checkpoint says You are here and the five completed objectives say Completed

  # Evidence [CONSTRUCTED]: views/profile/Story.svelte and state/story.ts handle
  # server capability, read status and an empty report independently.
  @GUI-STY-004
  Scenario Outline: Story explains why progress is missing
    Given <condition>
    When the player opens Story
    Then the timeline area shows <result>

    Examples:
      | condition                         | result                                    |
      | the server does not support Story | a message that progress is unavailable    |
      | the first Story read is pending   | a reading message                         |
      | the Story read returns an error   | the error and a Try again action          |
      | the server returns an empty list  | No checkpoints reported and no percentage |

  # Evidence [CONSTRUCTED]: state/story-follow.svelte.ts, state/story-live.ts and
  # records.svelte.ts read the running game and keep the last good report on a missed poll.
  @GUI-STY-005
  Scenario: The saved marker follows progress recorded by the running game
    Given a game is running, its prologue is incomplete and the Story timeline is open
    When the server reports a later saved checkpoint
    Then the timeline moves You are here to that checkpoint without the player reopening Story
    And a failed background read leaves the last reported progress visible
    And repeated background reads stop once the prologue is complete or no Story view is open

  # Evidence [CONSTRUCTED]: views/profile/Story.svelte, state/records.svelte.ts and
  # backend/reads.rs use the chosen data folder or remote server as the source of progress.
  @GUI-STY-006
  Scenario: Opening Story after changing servers reads the newly selected save
    Given a local save and a selected Story-capable remote server have different saved checkpoints
    When the player opens Story with the remote server selected
    Then the saved marker comes from the remote server's report
    And an unavailable remote server shows a read error instead of the local save's progress
