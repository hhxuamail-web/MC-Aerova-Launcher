#define MyAppName "风满启动器"
#define MyAppVersion "2.2.2-fixed"
#define MyAppPublisher "风满 Aerova"
#define MyAppExeName "Fengman-Aerova.exe"
#define MyAppId "{{A83D6876-73B7-49E3-9F62-4ACB69D4EF13}"

#ifndef ProjectRoot
  #define ProjectRoot ".."
#endif
#ifndef MyPrivilegesRequired
  #define MyPrivilegesRequired "admin"
#endif
#ifndef MyDefaultDir
  #define MyDefaultDir "{autopf}\风满启动器"
#endif
#ifndef MyLegacyInstallDir
  #define MyLegacyInstallDir "{autopf}\Aether Launcher"
#endif
#ifndef MyOutputBaseFilename
  #define MyOutputBaseFilename "Fengman-Aerova-" + MyAppVersion + "-setup"
#endif
#ifndef MyCompression
  #define MyCompression "lzma2/ultra64"
#endif

[Setup]
AppId={#MyAppId}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppCopyright=Copyright (C) 2026 风满 Aerova
VersionInfoVersion=2.2.2.0
VersionInfoProductVersion=2.2.2.0
VersionInfoProductName={#MyAppName}
VersionInfoDescription={#MyAppName} official installer
DefaultDirName={#MyDefaultDir}
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
DisableWelcomePage=no
OutputDir={#ProjectRoot}\dist
OutputBaseFilename={#MyOutputBaseFilename}
SetupIconFile={#ProjectRoot}\build\icon.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
UninstallDisplayName={#MyAppName} {#MyAppVersion}
WizardStyle=modern dynamic
WizardImageFile={#ProjectRoot}\build\aether-wizard.bmp
WizardSmallImageFile={#ProjectRoot}\build\aether-wizard-small.bmp
WizardImageFileDynamicDark={#ProjectRoot}\build\aether-wizard.bmp
WizardSmallImageFileDynamicDark={#ProjectRoot}\build\aether-wizard-small.bmp
WizardImageStretch=yes
WizardSizePercent=110
Compression={#MyCompression}
SolidCompression=yes
LZMAUseSeparateProcess=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
PrivilegesRequired={#MyPrivilegesRequired}
CloseApplications=no
CloseApplicationsFilter=*.exe,*.dll,*.pak,*.bin
RestartApplications=no
SetupLogging=yes
UsePreviousAppDir=yes
UsePreviousGroup=yes
UsePreviousTasks=yes
UsePreviousLanguage=yes
ChangesAssociations=no
AllowUNCPath=no
DirExistsWarning=auto

[Languages]
Name: "chinesesimp"; MessagesFile: "{#ProjectRoot}\build\languages\ChineseSimplified.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[CustomMessages]
chinesesimp.UninstallShortcut=卸载风满启动器
english.UninstallShortcut=Uninstall Fengman Aerova

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: checkedonce

[Files]
Source: "{#ProjectRoot}\dist\win-unpacked\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[InstallDelete]
Type: files; Name: "{app}\风满启动器.exe"
Type: files; Name: "{app}\resources\Aether-Launcher-Full-Uninstall.exe"
Type: files; Name: "{group}\Aether Launcher 完整卸载工具.lnk"
Type: files; Name: "{group}\Aether Launcher Full Uninstaller.lnk"
Type: files; Name: "{app}\docs\README.zh-CN.md"
Type: files; Name: "{app}\docs\README.md"
Type: files; Name: "{app}\docs\RELEASE-NOTES-2.0.0.zh-CN.md"
Type: files; Name: "{app}\docs\RELEASE-NOTES-2.0.0.md"
Type: files; Name: "{app}\docs\UNINSTALL.zh-CN.md"
Type: files; Name: "{app}\docs\UNINSTALL.md"

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"
Name: "{autoprograms}\{cm:UninstallShortcut}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"; Tasks: desktopicon

[Registry]
Root: HKA; Subkey: "Software\Microsoft\Windows\CurrentVersion\App Paths\{#MyAppExeName}"; ValueType: string; ValueName: ""; ValueData: "{app}\{#MyAppExeName}"; Flags: uninsdeletekey
Root: HKA; Subkey: "Software\Microsoft\Windows\CurrentVersion\App Paths\{#MyAppExeName}"; ValueType: string; ValueName: "Path"; ValueData: "{app}"; Flags: uninsdeletekey

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[Code]
const
  LegacyInstallDir = '{#MyLegacyInstallDir}';

procedure InitializeWizard;
begin
  WizardForm.Caption := '风满启动器 {#MyAppVersion}';
  if ActiveLanguage = 'chinesesimp' then
  begin
    WizardForm.WelcomeLabel1.Caption := '安装风满启动器 {#MyAppVersion}';
    WizardForm.WelcomeLabel2.Caption :=
      '山有风，时小满。'#13#10#13#10 +
      '风满启动器把实例、下载、内容、服务器与运行环境维护集中在一个清晰的工作台里。'#13#10#13#10 +
      '安装程序默认保留你的实例、存档、模组和账户数据。';
  end
  else
  begin
    WizardForm.WelcomeLabel1.Caption := 'Install 风满启动器 {#MyAppVersion}';
    WizardForm.WelcomeLabel2.Caption :=
      'Wind on the mountain. A moment just before fullness.'#13#10#13#10 +
      'Fengman Aerova brings instances, downloads, content, servers, and runtime care into one focused workspace.'#13#10#13#10 +
      'Existing instances, worlds, mods, and account data are preserved by default.';
  end;
end;

function FindText(const Text, Search: String; Start: Integer): Integer;
var
  I: Integer;
  Needle: String;
begin
  Result := 0;
  Needle := Search;
  if (Start < 1) or (Start > Length(Text)) or (Needle = '') then
    Exit;
  for I := Start to Length(Text) - Length(Needle) + 1 do
  begin
    if Copy(Text, I, Length(Needle)) = Needle then
    begin
      Result := I;
      Exit;
    end;
  end;
end;

function ExtractJsonString(const Json, KeyName: String): String;
var
  KeyPos, ValueStart, I: Integer;
  Ch: Char;
begin
  Result := '';
  KeyPos := FindText(Json, '"' + KeyName + '"', 1);
  if KeyPos = 0 then
    Exit;
  ValueStart := FindText(Json, '"', FindText(Json, ':', KeyPos + Length(KeyName) + 2) + 1);
  if ValueStart = 0 then
    Exit;
  I := ValueStart + 1;
  while I <= Length(Json) do
  begin
    Ch := Json[I];
    if Ch = '"' then
      Break;
    if Ch = '\' then
    begin
      Inc(I);
      if I > Length(Json) then
        Break;
      Ch := Json[I];
      if Ch = 'n' then Result := Result + #10
      else if Ch = 'r' then Result := Result + #13
      else if Ch = 't' then Result := Result + #9
      else Result := Result + Ch;
    end
    else
      Result := Result + Ch;
    Inc(I);
  end;
end;

function IsSafeDataPath(const Path: String): Boolean;
var
  Normalized: String;
begin
  Result := False;
  Normalized := RemoveBackslashUnlessRoot(Path);
  if Length(Normalized) < 4 then
    Exit;
  if CompareText(Normalized, RemoveBackslashUnlessRoot(ExpandConstant('{userprofile}'))) = 0 then
    Exit;
  if CompareText(Normalized, RemoveBackslashUnlessRoot(ExpandConstant('{sd}'))) = 0 then
    Exit;
  Result := True;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  LegacyUninstaller: String;
  ResultCode: Integer;
begin
  Result := '';
  LegacyUninstaller := ExpandConstant(LegacyInstallDir + '\Uninstall Aether Launcher.exe');
  if FileExists(LegacyUninstaller) then
  begin
    Exec(LegacyUninstaller, '/S', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    Sleep(1500);
  end;
  Exec('taskkill.exe', '/IM "Fengman-Aerova.exe" /F /T', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Exec('taskkill.exe', '/IM "风满启动器.exe" /F /T', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Exec('taskkill.exe', '/IM "Aether Launcher.exe" /F /T', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Sleep(400);
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  ConfigPath, ConfigText, CustomGameDir, DefaultGameDir, MessageText: String;
  ConfigLines: TArrayOfString;
  I: Integer;
  RemoveData: Boolean;
begin
  if CurUninstallStep <> usUninstall then
    Exit;
  RemoveData := False;
  ConfigPath := ExpandConstant('{userappdata}\Aether Launcher\config.json');
  ConfigText := '';
  if FileExists(ConfigPath) then
  begin
    if LoadStringsFromFile(ConfigPath, ConfigLines) then
      for I := 0 to GetArrayLength(ConfigLines) - 1 do
        ConfigText := ConfigText + ConfigLines[I] + #10;
  end;
  CustomGameDir := ExtractJsonString(ConfigText, 'gameDirectory');
  DefaultGameDir := ExpandConstant('{userappdata}\Aether Launcher\game');

  if not UninstallSilent then
  begin
    MessageText := '是否同时删除风满启动器的用户数据？'#13#10#13#10 +
      '包括实例、存档、模组、资源包、光影、账户、配置和下载缓存。'#13#10 +
      '此操作无法恢复。'#13#10#13#10 +
      '选择“否”将保留所有用户数据，仅卸载程序。';
    if (CustomGameDir <> '') and (CompareText(RemoveBackslashUnlessRoot(CustomGameDir), RemoveBackslashUnlessRoot(DefaultGameDir)) <> 0) then
      MessageText := MessageText + #13#10#13#10 + '检测到自定义游戏目录：' + #13#10 + CustomGameDir;
    RemoveData := MsgBox(MessageText, mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES;
  end;

  if RemoveData then
  begin
    DelTree(ExpandConstant('{userappdata}\Aether Launcher'), True, True, True);
    DelTree(ExpandConstant('{localappdata}\Aether Launcher'), True, True, True);
    DelTree(ExpandConstant('{localappdata}\aether-launcher-updater'), True, True, True);
    DelTree(ExpandConstant('{localappdata}\CrashDumps\Aether Launcher.exe'), True, True, True);
    if (CustomGameDir <> '') and
       (CompareText(RemoveBackslashUnlessRoot(CustomGameDir), RemoveBackslashUnlessRoot(DefaultGameDir)) <> 0) and
       IsSafeDataPath(CustomGameDir) then
      DelTree(CustomGameDir, True, True, True);
  end;
end;
