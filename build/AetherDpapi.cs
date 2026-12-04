using System;
using System.IO;
using System.Security.Cryptography;

internal static class AetherDpapi
{
    private static int Main(string[] args)
    {
        try
        {
            string mode = args.Length > 0 ? args[0].ToLowerInvariant() : "protect";
            string input = Console.In.ReadToEnd().Trim();
            byte[] data = Convert.FromBase64String(input);
            byte[] output;
            DataProtectionScope scope = DataProtectionScope.CurrentUser;

            if (mode == "unprotect" || mode == "decrypt")
            {
                output = ProtectedData.Unprotect(data, null, scope);
            }
            else if (mode == "protect" || mode == "encrypt")
            {
                output = ProtectedData.Protect(data, null, scope);
            }
            else
            {
                Console.Error.WriteLine("Unknown mode. Use protect or unprotect.");
                return 2;
            }

            Console.Out.Write(Convert.ToBase64String(output));
            return 0;
        }
        catch (Exception error)
        {
            Console.Error.WriteLine(error.Message);
            return 1;
        }
    }
}