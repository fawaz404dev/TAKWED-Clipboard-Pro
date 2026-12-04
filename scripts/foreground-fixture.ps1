param([Parameter(Mandatory=$true)][string]$Fixture)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$form = [System.Windows.Forms.Form]::new()
$form.Text = 'TAKWED native paste fixture'
$form.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
$form.Size = [System.Drawing.Size]::new(390,125)
$form.TopMost = $true
$inputBox = [System.Windows.Forms.TextBox]::new()
$inputBox.Dock = [System.Windows.Forms.DockStyle]::Fill
$inputBox.Tag = $Fixture
$form.Controls.Add($inputBox)
$timer = [System.Windows.Forms.Timer]::new()
$timer.Interval = 8000
$timer.Add_Tick({ $timer.Stop(); $form.Close() })
$form.Add_Shown({
  $inputBox.Focus()
  $form.Activate()
  $timer.Start()
})
$form.Add_Activated({
  [void]$inputBox.Focus()
  [Console]::WriteLine('ACTIVATED')
  [Console]::Out.Flush()
})
$inputBox.Add_TextChanged({
  param($sender,$args)
  if ($sender.Text -ceq [string]$sender.Tag) {
    [Console]::WriteLine('PASTED')
    [Console]::Out.Flush()
    $form.Close()
  } elseif ($sender.TextLength -gt 0) {
    [Console]::WriteLine('UNEXPECTED_TEXT')
    [Console]::Out.Flush()
  }
})
try { [void]$form.ShowDialog() } finally { $timer.Dispose(); $form.Dispose() }
