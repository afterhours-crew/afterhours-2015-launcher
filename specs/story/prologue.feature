# Status: DRAFT (not approved)
Feature: Browse saved prologue objectives

  # Evidence: The game server's story report describes the prologue checkpoints.
  @GUI-STY-001
  Scenario: Read progress at the hub
    Given the report includes three completed objectives out of five
    Then the Story card shows Prologue at 60 percent and names the next objective

  # Evidence: The launcher design places save edits behind a preview and confirmation.
  @GUI-STY-002
  Scenario: Browse a different objective
    When I enter Story from its hub card
    Then the list opens at my saved position
    And moving the highlight shows the objective's details while preserving my save
    And Back returns to the Story card
