// signatory signs Signatory payment authorizations with QDay's post-quantum SDK.
//
// Every key and signature here comes from github.com/qday-io/qday-pqc-sdk (ML-DSA-65 through
// liboqs). The command adds nothing cryptographic of its own: it reads a mnemonic, calls the
// SDK, and prints hex.
//
// The mnemonic is read from the SIGNATORY_MNEMONIC environment variable or from --mnemonic-file,
// never from the command line, so it does not show up in the process list or shell history.
package main

import (
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"os"
	"runtime/debug"
	"strings"

	"github.com/qday-io/qday-pqc-sdk/pqc"
)

const algorithm = pqc.AlgMLDSA65

func main() {
	if len(os.Args) < 2 {
		usage()
		os.Exit(2)
	}
	var err error
	switch os.Args[1] {
	case "version":
		err = cmdVersion()
	case "new-mnemonic":
		err = cmdNewMnemonic(os.Args[2:])
	case "public-key":
		err = cmdPublicKey(os.Args[2:])
	case "sign":
		err = cmdSign(os.Args[2:])
	case "verify":
		err = cmdVerify(os.Args[2:])
	case "help", "-h", "--help":
		usage()
	default:
		usage()
		os.Exit(2)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

func usage() {
	fmt.Fprint(os.Stderr, `signatory: ML-DSA-65 signing through qday-pqc-sdk

  signatory version
  signatory new-mnemonic [--words 24]
  signatory public-key   [--mnemonic-file FILE] [--passphrase-file FILE]
  signatory sign         --message 0xHEX [--mnemonic-file FILE] [--passphrase-file FILE]
  signatory verify       --message 0xHEX --signature 0xHEX --public-key 0xHEX

The mnemonic comes from SIGNATORY_MNEMONIC or --mnemonic-file. --message is the raw bytes to
sign, hex encoded; for a Signatory account that is the 32-byte digest the account checks.
`)
}

func cmdVersion() error {
	sdk := "github.com/qday-io/qday-pqc-sdk"
	if info, ok := debug.ReadBuildInfo(); ok {
		for _, dep := range info.Deps {
			if dep.Path == sdk {
				sdk += "@" + dep.Version
			}
		}
	}
	details, err := pqc.AlgorithmDetails(algorithm)
	if err != nil {
		return err
	}
	return printJSON(map[string]any{
		"sdk":             sdk,
		"liboqs":          pqc.Version(),
		"algorithm":       algorithm,
		"publicKeyBytes":  details.LengthPublicKey,
		"signatureBytes":  details.MaxLengthSignature,
		"nistLevel":       details.ClaimedNISTLevel,
	})
}

func cmdNewMnemonic(args []string) error {
	fs := flag.NewFlagSet("new-mnemonic", flag.ExitOnError)
	words := fs.Int("words", 24, "12, 15, 18, 21 or 24")
	_ = fs.Parse(args)
	mnemonic, err := pqc.NewMnemonic(*words)
	if err != nil {
		return err
	}
	fmt.Println(mnemonic)
	return nil
}

func cmdPublicKey(args []string) error {
	fs := flag.NewFlagSet("public-key", flag.ExitOnError)
	mnemonicFile := fs.String("mnemonic-file", "", "file holding the BIP-39 mnemonic")
	passphraseFile := fs.String("passphrase-file", "", "file holding the optional BIP-39 passphrase")
	_ = fs.Parse(args)

	signer, err := loadSigner(*mnemonicFile, *passphraseFile)
	if err != nil {
		return err
	}
	defer signer.Clean()
	fmt.Println("0x" + hex.EncodeToString(signer.PublicKey()))
	return nil
}

func cmdSign(args []string) error {
	fs := flag.NewFlagSet("sign", flag.ExitOnError)
	mnemonicFile := fs.String("mnemonic-file", "", "file holding the BIP-39 mnemonic")
	passphraseFile := fs.String("passphrase-file", "", "file holding the optional BIP-39 passphrase")
	messageHex := fs.String("message", "", "bytes to sign, hex")
	_ = fs.Parse(args)

	message, err := decodeHex("message", *messageHex)
	if err != nil {
		return err
	}
	signer, err := loadSigner(*mnemonicFile, *passphraseFile)
	if err != nil {
		return err
	}
	defer signer.Clean()

	signature, err := signer.Sign(message)
	if err != nil {
		return err
	}
	// Never hand out a signature the SDK itself would not accept.
	ok, err := pqc.Verify(algorithm, message, signature, signer.PublicKey())
	if err != nil {
		return err
	}
	if !ok {
		return errors.New("the SDK did not verify its own signature")
	}
	fmt.Println("0x" + hex.EncodeToString(signature))
	return nil
}

func cmdVerify(args []string) error {
	fs := flag.NewFlagSet("verify", flag.ExitOnError)
	messageHex := fs.String("message", "", "signed bytes, hex")
	signatureHex := fs.String("signature", "", "signature, hex")
	publicKeyHex := fs.String("public-key", "", "ML-DSA-65 public key, hex")
	_ = fs.Parse(args)

	message, err := decodeHex("message", *messageHex)
	if err != nil {
		return err
	}
	signature, err := decodeHex("signature", *signatureHex)
	if err != nil {
		return err
	}
	publicKey, err := decodeHex("public-key", *publicKeyHex)
	if err != nil {
		return err
	}
	ok, err := pqc.Verify(algorithm, message, signature, publicKey)
	if err != nil {
		return err
	}
	fmt.Println(ok)
	if !ok {
		os.Exit(1)
	}
	return nil
}

func loadSigner(mnemonicFile, passphraseFile string) (*pqc.Signer, error) {
	mnemonic := os.Getenv("SIGNATORY_MNEMONIC")
	if mnemonicFile != "" {
		raw, err := os.ReadFile(mnemonicFile)
		if err != nil {
			return nil, fmt.Errorf("read mnemonic file: %w", err)
		}
		mnemonic = string(raw)
	}
	mnemonic = strings.Join(strings.Fields(mnemonic), " ")
	if mnemonic == "" {
		return nil, errors.New("no mnemonic: set SIGNATORY_MNEMONIC or pass --mnemonic-file")
	}
	passphrase := os.Getenv("SIGNATORY_PASSPHRASE")
	if passphraseFile != "" {
		raw, err := os.ReadFile(passphraseFile)
		if err != nil {
			return nil, fmt.Errorf("read passphrase file: %w", err)
		}
		passphrase = strings.TrimRight(string(raw), "\r\n")
	}
	return pqc.GenerateFromMnemonic(algorithm, mnemonic, passphrase)
}

func decodeHex(name, value string) ([]byte, error) {
	value = strings.TrimPrefix(strings.TrimSpace(value), "0x")
	if value == "" {
		return nil, fmt.Errorf("--%s is required", name)
	}
	out, err := hex.DecodeString(value)
	if err != nil {
		return nil, fmt.Errorf("--%s is not hex: %w", name, err)
	}
	return out, nil
}

func printJSON(v any) error {
	enc := json.NewEncoder(os.Stdout)
	enc.SetIndent("", "  ")
	return enc.Encode(v)
}
