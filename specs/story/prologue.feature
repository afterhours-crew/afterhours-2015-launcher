# Status: DRAFT (not approved)
Feature: Browse saved prologue objectives

  # Evidence: The game server's story report describes the prologue checkpoints.
  @GUI-STY-001
  Scenario: Read progress at the hub
    Given the report includes three completed objectives out of five
    Then the Story card shows Prologue at 60 percent and names the next objective

  # Evidence: The requested Story screen is a read-only timeline.
  @GUI-STY-002
  Scenario: Browse a different objective
    When I enter Story from its hub card
    Then the list opens at my saved position
    And every reported checkpoint is shown in story order
    And moving the highlight leaves the current-position marker on my saved checkpoint
    And Back returns to the Story card
