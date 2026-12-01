param(
    [Parameter(Mandatory=$true)]
    [string]$Uri
)

try {
    # Remove protocol prefix.
    # Accept both:
    #   openfile://...
    #   openfile:...
    $encodedPath = $Uri -replace '^openfile:(//)?', ''

    # Decode URL encoding:
    # %20 -> space
    # %3A -> :
    # %5C -> \
    $path = [System.Uri]::UnescapeDataString($encodedPath)

    if (-not (Test-Path -LiteralPath $path)) {
        Add-Type -AssemblyName PresentationFramework
        [System.Windows.MessageBox]::Show(
            "File not found:`n`n$path",
            "Open File",
            "OK",
            "Error"
        )
        exit 1
    }

    # Let Windows open the file using its default application.
    Start-Process -FilePath $path
}
catch {
    Add-Type -AssemblyName PresentationFramework
    [System.Windows.MessageBox]::Show(
        $_.Exception.Message,
        "Open File Error",
        "OK",
        "Error"
    )

    exit 1
}