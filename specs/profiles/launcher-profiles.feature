# Status: DRAFT (not approved)
Feature: Local launcher profiles

  # Evidence: Launcher onboarding and account management design, December 2026.
  @GUI-PRO-001
  Scenario: Enter the launcher
    Given the launcher has no profiles
    When I choose a picture and confirm a name
    Then Home opens with my new identity
    And opening the launcher again resumes that identity

  # Evidence: Existing installations have local game careers predating launcher profiles.
  @GUI-PRO-002
  Scenario: Keep game storage separate
    Given my first profile has adopted my existing game settings and files
    When I create a second profile
    Then each game gets its own settings and local files for that profile
    And switching back restores my first profile's career
    And removing a profile retires its identity and preserves its files

  # Evidence: Players can use their own image when creating or editing a profile.
  @GUI-PRO-003
  Scenario: Keep a custom picture
    When I choose an image and save my profile
    Then my picture appears in the header, chooser and profile page
    And it survives restarting the launcher and moving the original file
    And I can replace it with a preset

  # Evidence: The profile page brings together identity and game save locations.
  @GUI-PRO-004
  Scenario: Inspect my games
    When I open my profile from the header and choose Games
    Then I see the games added to my active profile and their reported save locations
    And a save on another server is identified as remote
